// Shared helpers for the walkthrough video pipeline (tts, assemble, verify, run).
// No scene content lives here: everything comes from scenes/<video>.json.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const VIDEO_SCRIPTS = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(VIDEO_SCRIPTS, '..', '..');
// VIDEO_SCENES_DIR points the pipeline at another manifest folder (pipeline self-tests); normally unset.
export const SCENES_DIR = process.env.VIDEO_SCENES_DIR ? path.resolve(process.env.VIDEO_SCENES_DIR) : path.join(VIDEO_SCRIPTS, 'scenes');
export const CACHE_DIR = path.join(REPO_ROOT, '.video-cache');
export const PUBLIC_VIDEO_DIR = path.join(REPO_ROOT, 'public', 'video');

// Timing rules (MANIFEST.md "Scene timing").
export const FPS = 30;
export const LEAD_IN = 0.3;      // narration starts this far into a scene
export const AUDIO_PAD = 0.6;    // scene = audio + this
export const MIN_SECONDS = 3;    // default floor when a scene has no minSeconds
export const CROSSFADE = 0.4;    // between scenes

export const DEFAULT_VOICE = 'en-US-AndrewMultilingualNeural';
export const DEFAULT_RATE = '-4%';

export function cachePaths(video) {
  const d = (k) => path.join(CACHE_DIR, k, video);
  return {
    audio: d('audio'),
    slides: d('slides'),
    footage: d('footage'),
    segments: d('segments'),
    verify: path.join(CACHE_DIR, 'verify'),
    fonts: path.join(CACHE_DIR, 'fonts'),
    finalMp4: path.join(PUBLIC_VIDEO_DIR, `${video}.mp4`),
    finalJpg: path.join(PUBLIC_VIDEO_DIR, `${video}.jpg`),
    finalVtt: path.join(PUBLIC_VIDEO_DIR, `${video}.vtt`),
    finalJson: path.join(PUBLIC_VIDEO_DIR, `${video}.json`),
  };
}

/** Repo-relative path with forward slashes: safe inside FFmpeg filter strings (no drive colon) when cwd = REPO_ROOT. */
export function rel(p) {
  return path.relative(REPO_ROOT, p).split(path.sep).join('/');
}

// ---------------------------------------------------------------- CLI args

/** Tiny argv parser: --flag, --key value, --key=value. Repeated or comma-separated values are kept as a list in `_lists`. */
export function parseArgs(argv = process.argv.slice(2)) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { out._.push(a); continue; }
    let key = a.slice(2);
    let val;
    const eq = key.indexOf('=');
    if (eq >= 0) { val = key.slice(eq + 1); key = key.slice(0, eq); }
    else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) { val = argv[++i]; }
    else val = true;
    out[key] = out[key] && val !== true && out[key] !== true ? `${out[key]},${val}` : val;
  }
  return out;
}

/** "a,b" | ["a","b"] | undefined -> Set or null */
export function listArg(v) {
  if (v === undefined || v === true || v === '') return null;
  return new Set(String(v).split(',').map((s) => s.trim()).filter(Boolean));
}

// ---------------------------------------------------------------- manifests

/** Videos with a manifest. Files starting with "_" are skipped unless named explicitly. */
export function listVideos() {
  if (!fs.existsSync(SCENES_DIR)) return [];
  return fs.readdirSync(SCENES_DIR)
    .filter((f) => f.endsWith('.json') && !f.startsWith('_'))
    .map((f) => f.slice(0, -5))
    .sort();
}

export function loadManifest(video) {
  const file = path.join(SCENES_DIR, `${video}.json`);
  if (!fs.existsSync(file)) throw new Error(`No manifest for "${video}" (expected ${file})`);
  let m;
  try { m = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { throw new Error(`Manifest ${file} is not valid JSON: ${e.message}`); }
  if (!Array.isArray(m.scenes) || m.scenes.length === 0) throw new Error(`Manifest ${file} has no scenes`);
  m.video = m.video || video;
  if (m.video !== video) throw new Error(`Manifest ${file} says video "${m.video}" but the file is named "${video}"`);
  const ids = new Set();
  for (const s of m.scenes) {
    if (!s.id) throw new Error(`${file}: a scene has no id`);
    if (ids.has(s.id)) throw new Error(`${file}: duplicate scene id ${s.id}`);
    ids.add(s.id);
    if (s.type !== 'slide' && s.type !== 'app') throw new Error(`${file}: scene ${s.id} has type "${s.type}" (expected slide or app)`);
    s.narration = typeof s.narration === 'string' ? s.narration : '';
  }
  return m;
}

/** --video x[,y] -> those manifests (underscore files allowed when named); otherwise every non-underscore manifest. */
export function loadManifests(videoArg) {
  const named = listArg(videoArg);
  const videos = named ? [...named] : listVideos();
  if (videos.length === 0) throw new Error(`No manifests found in ${SCENES_DIR}`);
  return videos.map(loadManifest);
}

// ---------------------------------------------------------------- timing

export const roundUpToFrame = (s) => Math.ceil(s * FPS - 1e-6) / FPS;

export function readAudioMeta(video, id) {
  const f = path.join(cachePaths(video).audio, `${id}.json`);
  if (!fs.existsSync(f)) return null;
  try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; }
}

/**
 * Scene length in seconds, rounded up to a whole frame:
 * max(audio + 0.6, minSeconds ?? 3). Throws if a narrated scene has no audio yet.
 */
export function sceneDuration(video, scene, audioMeta = readAudioMeta(video, scene.id)) {
  const floor = typeof scene.minSeconds === 'number' ? scene.minSeconds : MIN_SECONDS;
  if (!scene.narration.trim()) return roundUpToFrame(floor);
  if (!audioMeta || typeof audioMeta.duration !== 'number') {
    throw new Error(`No narration audio for ${video}/${scene.id}; run: node tts.mjs --video ${video}`);
  }
  return roundUpToFrame(Math.max(audioMeta.duration + AUDIO_PAD, floor));
}

/** Every scene with its duration and its start on the final (crossfaded) timeline. */
export function timeline(manifest) {
  let t = 0;
  return manifest.scenes.map((scene, i) => {
    const audio = scene.narration.trim() ? readAudioMeta(manifest.video, scene.id) : null;
    const duration = sceneDuration(manifest.video, scene, audio);
    const start = i === 0 ? 0 : t - CROSSFADE;
    t = start + duration;
    return { scene, index: i, duration, start, audio };
  });
}

export const expectedTotal = (tl) => tl.reduce((s, x) => s + x.duration, 0) - CROSSFADE * Math.max(0, tl.length - 1);

// ---------------------------------------------------------------- text

/**
 * Split narration into sentences. Splits after . ! ? (optionally followed by a closing quote/bracket)
 * when whitespace and an uppercase letter, digit, quote or currency sign follow. "2.84", "e.g. the" stay intact.
 */
export function splitSentences(text) {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t) return [];
  const out = [];
  const re = /[.!?…]+["'”’)\]]*\s+(?=["'“‘(]?[A-Z0-9₹])/g;
  let last = 0;
  let m;
  while ((m = re.exec(t))) {
    const end = m.index + m[0].trimEnd().length;
    const prev = t.slice(Math.max(last, m.index - 4), m.index + 1);
    if (/\b(e\.g|i\.e|vs|Mr|Mrs|Ms|Dr|St|No)\.$/i.test(prev)) continue; // abbreviations
    out.push(t.slice(last, end).trim());
    last = m.index + m[0].length;
  }
  out.push(t.slice(last).trim());
  return out.filter(Boolean);
}

export const sha256 = (s) => createHash('sha256').update(s).digest('hex');

// ---------------------------------------------------------------- processes

const binCache = new Map();
/**
 * Resolve ffmpeg/ffprobe to a working executable. FFMPEG / FFPROBE env vars win; otherwise the first PATH entry
 * that exists and runs (skips stale links, e.g. a WinGet\Links shim left pointing at an uninstalled build).
 */
export function bin(name) {
  if (binCache.has(name)) return binCache.get(name);
  const override = process.env[name.toUpperCase()];
  let found = override || null;
  if (!found) {
    const exts = process.platform === 'win32' ? ['.exe', ''] : [''];
    for (const dir of (process.env.PATH || '').split(path.delimiter).filter(Boolean)) {
      for (const ext of exts) {
        const cand = path.join(dir, name + ext);
        try { fs.statSync(cand); } catch { continue; } // statSync follows links: broken links throw
        if (!spawnSync(cand, ['-version'], { windowsHide: true }).error) { found = cand; break; }
      }
      if (found) break;
    }
  }
  if (!found) throw new Error(`${name} not found on PATH (set ${name.toUpperCase()} to its full path)`);
  binCache.set(name, found);
  return found;
}

/**
 * Run a command. Resolves { stdout, stderr }. On failure rejects with the tail of stderr
 * (printed live when opts.live is true). Never uses a shell, so arguments need no quoting.
 */
export function run(cmd, args, opts = {}) {
  const { cwd = REPO_ROOT, live = false, input, env } = opts;
  const exe = cmd === 'ffmpeg' || cmd === 'ffprobe' ? bin(cmd) : cmd;
  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, { cwd, env: env ? { ...process.env, ...env } : process.env, windowsHide: true });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; if (live) process.stdout.write(d); });
    child.stderr.on('data', (d) => { stderr += d; if (live) process.stderr.write(d); });
    if (input !== undefined) child.stdin.end(input); else child.stdin.end();
    child.on('error', (e) => reject(new Error(`Could not start ${cmd}: ${e.message}`)));
    child.on('close', (code) => {
      if (code === 0) return resolve({ stdout, stderr });
      const tail = stderr.split(/\r?\n/).filter(Boolean).slice(-25).join('\n');
      const err = new Error(`${cmd} exited with code ${code}\n${tail}`);
      err.stderr = stderr; err.stdout = stdout; err.code = code;
      reject(err);
    });
  });
}

/** Run a node script in this folder with inherited stdio. Resolves the exit code. */
export function runNodeScript(script, args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(VIDEO_SCRIPTS, script), ...args], { cwd: VIDEO_SCRIPTS, stdio: 'inherit' });
    child.on('close', (code) => resolve(code ?? 1));
    child.on('error', () => resolve(1));
  });
}

export async function ffprobeJson(file) {
  const { stdout } = await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file]);
  return JSON.parse(stdout);
}

export async function ffprobeDuration(file) {
  const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file]);
  const d = parseFloat(stdout.trim());
  if (!Number.isFinite(d)) throw new Error(`ffprobe could not read a duration from ${file}`);
  return d;
}

// ---------------------------------------------------------------- async helpers

/** Run fn over items with at most `limit` in flight. Rejects on the first failure after in-flight work settles. */
export async function pool(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  let failure = null;
  async function worker() {
    while (!failure && next < items.length) {
      const i = next++;
      try { results[i] = await fn(items[i], i); }
      catch (e) { failure = failure || e; }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  if (failure) throw failure;
  return results;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Retry with exponential backoff and jitter. `shouldRetry(err)` decides; err.retryAfterMs is honoured.
 */
export async function retry(fn, { retries = 5, baseMs = 800, maxMs = 20000, shouldRetry = () => true, label = 'request' } = {}) {
  for (let attempt = 0; ; attempt++) {
    try { return await fn(attempt); }
    catch (e) {
      if (attempt >= retries || !shouldRetry(e)) throw e;
      const wait = e.retryAfterMs ?? Math.min(maxMs, baseMs * 2 ** attempt) * (0.75 + Math.random() * 0.5);
      console.warn(`  ${label}: ${e.message.split('\n')[0]} (retry ${attempt + 1}/${retries} in ${(wait / 1000).toFixed(1)} s)`);
      await sleep(wait);
    }
  }
}

// ---------------------------------------------------------------- misc

export function ensureDir(d) { fs.mkdirSync(d, { recursive: true }); return d; }

export function fileStamp(f) {
  try { const s = fs.statSync(f); return { size: s.size, mtime: Math.round(s.mtimeMs) }; } catch { return null; }
}

/** Find a TTF/OTF for burned-in text (Inter if installed, else Segoe UI, else a common sans) and copy it into the cache. Returns a repo-relative path. */
export function captionFont(weight = 'semibold') {
  const winFonts = path.join(process.env.WINDIR || 'C:\\Windows', 'Fonts');
  const userFonts = process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Microsoft', 'Windows', 'Fonts') : null;
  const names = weight === 'semibold'
    ? ['Inter-SemiBold.ttf', 'Inter-SemiBold.otf', 'Inter_18pt-SemiBold.ttf', 'seguisb.ttf', 'segoeui.ttf']
    : ['Inter-Regular.ttf', 'Inter-Regular.otf', 'Inter_18pt-Regular.ttf', 'segoeui.ttf'];
  const dirs = [userFonts, winFonts, '/usr/share/fonts/truetype/inter', '/usr/share/fonts/truetype/dejavu', '/Library/Fonts', '/System/Library/Fonts'].filter(Boolean);
  const candidates = [];
  for (const d of dirs) for (const n of names) candidates.push(path.join(d, n));
  candidates.push('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/System/Library/Fonts/Helvetica.ttc');
  const found = candidates.find((f) => fs.existsSync(f));
  if (!found) throw new Error('No TTF font found for captions (looked for Inter, Segoe UI, DejaVu Sans)');
  const dir = ensureDir(cachePaths('_').fonts);
  const dest = path.join(dir, path.basename(found));
  if (!fs.existsSync(dest)) fs.copyFileSync(found, dest);
  return rel(dest);
}

export const fmt = {
  s: (x) => `${x.toFixed(2)} s`,
  mb: (bytes) => `${(bytes / 1048576).toFixed(2)} MB`,
  clock: (x) => { const m = Math.floor(x / 60); return `${m}:${(x - m * 60).toFixed(1).padStart(4, '0')}`; },
};

/** Print a fixed-width table. rows: array of arrays. */
export function table(header, rows) {
  const all = [header, ...rows].map((r) => r.map((c) => String(c ?? '')));
  const w = header.map((_, i) => Math.max(...all.map((r) => r[i].length)));
  const line = (r) => r.map((c, i) => c.padEnd(w[i])).join('  ');
  console.log(line(all[0]));
  console.log(w.map((n) => '-'.repeat(n)).join('  '));
  for (const r of all.slice(1)) console.log(line(r));
}
