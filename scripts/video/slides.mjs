#!/usr/bin/env node
/**
 * Renders the animated slide scenes of each video manifest into exactly timed clips.
 *
 *   node slides.mjs [--video customer[,partner]] [--scene C00[,C05]] [--width 1280 --height 720] [--fps 30]
 *                   [--force] [--concurrency 3] [--capture frames|record]
 *
 * Reads scenes/<video>.json (every file not starting with "_" by default; "--video _sample" works explicitly) and, for each
 * scene with type "slide", writes
 *   .video-cache/slides/<video>/<id>.webm   VP9, yuv420p, constant <fps>, exactly ceil(duration * fps) frames, from t = 0
 *   .video-cache/slides/<video>/<id>.json   { hash, duration, frames, fps, width, height, trimStart: 0, audio, estimated, cues, capture }
 * The .webm needs no trimming: it starts on the slide's first frame and lasts exactly `duration`.
 *
 * Duration: max(audio + 0.6, minSeconds ?? 3), rounded up to a whole frame. Audio comes from
 * .video-cache/audio/<video>/<id>.json ({ duration }); without it the narration is estimated at 2.6 words a second (warned).
 * When that file carries word timings, summary and diagram items are cued to the moment the narration names them
 * (narration starts 0.3 s into the scene); items it does not name are spread evenly, the last at about 70%.
 *
 * Capture modes:
 *   frames (default)  Every animation on the page is driven by the Web Animations API, so the page is stepped with
 *                     window.__seek(i / fps) and each frame is screenshotted straight into FFmpeg. Exact timing, no lead to
 *                     trim, full quality, and independent of machine load.
 *   record            Playwright recordVideo in real time. Needs Playwright's own ffmpeg build ("npx playwright install
 *                     ffmpeg"). The page holds frame 0 under a flat magenta sync field; playback starts in the frame the
 *                     field is removed, the first non-magenta frame is found in the raw recording, and the clip is cut
 *                     there and re-encoded to the same exact length (trimStart is recorded in the sidecar).
 *
 * Uses the system Microsoft Edge (channel "msedge"); Playwright's bundled Chromium is not needed.
 */
import { chromium } from 'playwright';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const SCENES_DIR = path.join(HERE, 'scenes');
const SLIDES_SRC = path.join(HERE, 'slides');
const CACHE = path.join(ROOT, '.video-cache');
const PAGE_URL = pathToFileURL(path.join(SLIDES_SRC, 'slide.html')).href;
const NARRATION_OFFSET = 0.3; // MANIFEST: the narration starts 0.3 s into the scene
const FORBIDDEN = /\b(demo|sample|synthetic|test|fictional|dummy|mock)\b/i;
const VP9 = ['-c:v', 'libvpx-vp9', '-crf', '20', '-b:v', '0', '-deadline', 'good', '-cpu-used', '3', '-row-mt', '1',
  '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'];

/* ---------- CLI ---------- */

function parseArgs(argv) {
  const out = { video: [], scene: [], width: 1280, height: 720, fps: 30, force: false, concurrency: 3, capture: 'frames' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) throw new Error(`Unknown argument: ${a}`);
    const eq = a.indexOf('=');
    const key = a.slice(2, eq < 0 ? undefined : eq);
    const next = () => (eq >= 0 ? a.slice(eq + 1) : argv[++i]);
    switch (key) {
      case 'video': out.video.push(...String(next()).split(',').filter(Boolean)); break;
      case 'scene': out.scene.push(...String(next()).split(',').filter(Boolean)); break;
      case 'width': out.width = Number(next()); break;
      case 'height': out.height = Number(next()); break;
      case 'fps': out.fps = Number(next()); break;
      case 'concurrency': out.concurrency = Math.max(1, Number(next()) || 1); break;
      case 'capture': out.capture = String(next()); break;
      case 'force': out.force = true; break;
      case 'help':
        console.log('node slides.mjs [--video customer] [--scene C00] [--width 1280 --height 720] [--fps 30] [--force] [--concurrency 3] [--capture frames|record]');
        process.exit(0);
        break;
      default: throw new Error(`Unknown argument: ${a}`);
    }
  }
  if (!(out.width > 0 && out.height > 0)) throw new Error('--width and --height must be positive');
  if (out.width % 2 || out.height % 2) throw new Error('--width and --height must be even (yuv420p)');
  if (!(out.fps > 0)) throw new Error('--fps must be positive');
  if (!['frames', 'record'].includes(out.capture)) throw new Error('--capture must be frames or record');
  return out;
}

/* ---------- Helpers ---------- */

const sha256 = (s) => createHash('sha256').update(s).digest('hex');
const exists = (p) => fs.access(p).then(() => true, () => false);
const readJson = async (p) => JSON.parse(await fs.readFile(p, 'utf8'));
const round3 = (n) => Math.round(n * 1000) / 1000;

const binCache = new Map();
/**
 * ffmpeg / ffprobe executable: FFMPEG / FFPROBE env vars win, else the first PATH entry that exists and runs
 * (skips stale links such as a WinGet\Links shim pointing at an uninstalled build).
 */
function bin(name) {
  if (binCache.has(name)) return binCache.get(name);
  let found = process.env[name.toUpperCase()] || null;
  if (!found) {
    const exts = process.platform === 'win32' ? ['.exe', ''] : [''];
    outer: for (const dir of (process.env.PATH || '').split(path.delimiter).filter(Boolean)) {
      for (const ext of exts) {
        const cand = path.join(dir, name + ext);
        if (!existsSync(cand)) continue;
        if (!spawnSync(cand, ['-version'], { windowsHide: true }).error) { found = cand; break outer; }
      }
    }
  }
  if (!found) throw new Error(`${name} not found on PATH (set ${name.toUpperCase()} to its full path)`);
  binCache.set(name, found);
  return found;
}

function run(cmd, args, { capture = 'string' } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin(cmd), args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    const out = [];
    let err = '';
    child.stdout.on('data', (d) => out.push(d));
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) return reject(new Error(`${cmd} exited ${code}: ${err.slice(-2000)}`));
      const buf = Buffer.concat(out);
      resolve(capture === 'buffer' ? buf : buf.toString('utf8'));
    });
  });
}

async function rendererVersion() {
  const files = (await fs.readdir(SLIDES_SRC)).filter((f) => /\.(html|css|js)$/.test(f)).sort();
  const h = createHash('sha256');
  for (const f of files) h.update(f).update(await fs.readFile(path.join(SLIDES_SRC, f)));
  return h.digest('hex').slice(0, 16);
}

function slideText(slide) {
  const items = (slide.items || []).map((i) => (typeof i === 'object' ? `${i.label ?? ''} ${i.detail ?? ''}` : i));
  return [slide.eyebrow, slide.heading, slide.sub, ...items].filter(Boolean).join(' ');
}

const norm = (w) => String(w).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
const itemLabel = (it) => (typeof it === 'object' ? String(it.label ?? '') : String(it).split(/\s+[—–]\s+/)[0]);

/**
 * Scene-relative times at which the narration names each item, from TTS word timings; null where it does not.
 * Matches each label's first two words in order, so "Start a claim" is found after "Claims".
 */
function cueItems(items, words) {
  if (!Array.isArray(words) || !words.length || !items?.length) return null;
  const spoken = words.map((w) => ({ t: norm(w.t ?? w.text ?? ''), s: Number(w.s ?? w.start) }));
  let from = 0;
  const cues = items.map((it) => {
    const toks = itemLabel(it).split(/\s+/).map(norm).filter(Boolean);
    if (!toks.length) return null;
    for (let j = from; j < spoken.length; j++) {
      const stem = (a, b) => a === b || (b.length > 3 && (a === `${b}s` || b === `${a}s`));
      if (!stem(spoken[j].t, toks[0])) continue;
      if (toks.length > 1 && !(spoken[j + 1] && stem(spoken[j + 1].t, toks[1]))) continue;
      from = j + 1;
      return round3(spoken[j].s + NARRATION_OFFSET - 0.15);
    }
    return null;
  });
  return cues.some((c) => c != null) ? cues : null;
}

/* ---------- Planning ---------- */

async function listVideos(requested) {
  if (requested.length) return requested;
  return (await fs.readdir(SCENES_DIR))
    .filter((f) => f.endsWith('.json') && !f.startsWith('_'))
    .map((f) => f.replace(/\.json$/, ''))
    .sort();
}

async function planScenes(opts, version) {
  const jobs = [];
  for (const video of await listVideos(opts.video)) {
    const file = path.join(SCENES_DIR, `${video}.json`);
    if (!(await exists(file))) throw new Error(`No manifest: ${path.relative(ROOT, file)}`);
    const manifest = await readJson(file);
    const ids = new Set();
    for (const scene of manifest.scenes || []) {
      if (ids.has(scene.id)) throw new Error(`${video}: duplicate scene id ${scene.id}`);
      ids.add(scene.id);
      if (scene.type !== 'slide') continue;
      if (opts.scene.length && !opts.scene.includes(scene.id)) continue;
      if (!scene.slide || !scene.slide.kind) throw new Error(`${video}/${scene.id}: slide scene has no slide.kind`);

      const narration = String(scene.narration || '').trim();
      const audioJson = path.join(CACHE, 'audio', video, `${scene.id}.json`);
      let audio = 0;
      let estimated = false;
      let words = null;
      if (await exists(audioJson)) {
        const a = await readJson(audioJson);
        audio = Number(a.duration) || 0;
        words = a.words || null;
        if (typeof a.narration === 'string' && a.narration.trim() !== narration) {
          console.warn(`! ${video}/${scene.id}: audio was made for different narration; it may be stale (using ${audio.toFixed(2)} s)`);
        }
      } else if (narration) {
        const count = narration.split(/\s+/).filter(Boolean).length;
        audio = count / 2.6;
        estimated = true;
        console.warn(`! ${video}/${scene.id}: no audio yet; estimating ${count} words → ${audio.toFixed(2)} s`);
      }
      const minSeconds = scene.minSeconds ?? 3;
      const raw = Math.max(audio > 0 ? audio + 0.6 : 0, minSeconds);
      const frames = Math.ceil(raw * opts.fps - 1e-6);
      const duration = frames / opts.fps;

      const portal = scene.slide.portal || (manifest.video === 'overview' || video === 'overview' ? 'overview' : manifest.portal || 'customer');
      const slide = { ...scene.slide, portal, duration };
      if (['summary', 'diagram'].includes(slide.kind) && !slide.cues) {
        const cues = cueItems(slide.items, words);
        if (cues) slide.cues = cues;
      }
      const text = slideText(slide);
      if (FORBIDDEN.test(text)) console.warn(`! ${video}/${scene.id}: slide text contains "${text.match(FORBIDDEN)[0]}", which the interface must not show`);

      const hash = sha256(JSON.stringify({ slide, duration, width: opts.width, height: opts.height, fps: opts.fps, capture: opts.capture, version }));
      const outDir = path.join(CACHE, 'slides', video);
      jobs.push({
        video, id: scene.id, slide, duration, frames, audio, estimated, hash,
        out: path.join(outDir, `${scene.id}.webm`),
        sidecar: path.join(outDir, `${scene.id}.json`),
        rawDir: path.join(outDir, '.raw', scene.id),
      });
    }
  }
  return jobs;
}

/* ---------- Page ---------- */

async function openSlide(context, job) {
  await context.addInitScript((s) => { window.__SLIDE__ = s; }, job.slide);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${PAGE_URL}?hold=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__ready === true || !!window.__error, null, { timeout: 20000 });
  const state = await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { error: window.__error || null, fontsOk: !!window.__fontsOk };
  });
  if (state.error || errors.length) throw new Error(`slide page error: ${state.error || errors.join('; ')}`);
  if (!state.fontsOk) console.warn(`! ${job.video}/${job.id}: Inter Variable did not load; using a fallback font`);
  return page;
}

/* ---------- Capture: frames (default) ---------- */

async function captureFrames(browser, job, opts, tmpOut) {
  const context = await browser.newContext({ viewport: { width: opts.width, height: opts.height }, deviceScaleFactor: 1 });
  const ff = spawn(bin('ffmpeg'), [
    '-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(opts.fps), '-c:v', 'png', '-i', 'pipe:0',
    '-frames:v', String(job.frames), '-an', '-vf', 'format=yuv420p', '-g', String(opts.fps * 2), ...VP9, tmpOut,
  ], { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
  let ffErr = '';
  ff.stderr.on('data', (d) => { ffErr += d; });
  const ffDone = new Promise((resolve, reject) => {
    ff.on('error', reject);
    ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}: ${ffErr.slice(-1500)}`))));
  });
  ffDone.catch(() => {});
  try {
    const page = await openSlide(context, job);
    const cdp = await context.newCDPSession(page);
    for (let i = 0; i < job.frames; i++) {
      await page.evaluate((t) => window.__seek(t), i / opts.fps);
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, captureBeyondViewport: false });
      if (!ff.stdin.write(Buffer.from(data, 'base64'))) await new Promise((r) => ff.stdin.once('drain', r));
    }
    ff.stdin.end();
    await ffDone;
  } catch (err) {
    ff.stdin.destroy();
    ff.kill();
    throw err;
  } finally {
    await context.close();
  }
  return { trimStart: 0 };
}

/* ---------- Capture: record (Playwright recordVideo) ---------- */

/** Frame times (s) and a 1x1 average colour per frame of the raw recording. */
async function frameSignature(file) {
  const times = (await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'frame=best_effort_timestamp_time', '-of', 'csv=p=0', file]))
    .split(/\r?\n/).map((l) => parseFloat(l)).filter((n) => Number.isFinite(n));
  const rgb = await run('ffmpeg', ['-v', 'error', '-i', file, '-fps_mode', 'passthrough', '-vf', 'scale=4:4:flags=area,scale=1:1:flags=area,format=rgb24', '-f', 'rawvideo', 'pipe:1'], { capture: 'buffer' });
  const frames = [];
  for (let i = 0; i < Math.min(times.length, Math.floor(rgb.length / 3)); i++) frames.push({ t: times[i], r: rgb[i * 3], g: rgb[i * 3 + 1], b: rgb[i * 3 + 2] });
  return frames;
}
const isSync = (f) => f.r > 200 && f.g < 90 && f.b > 200;

async function captureRecord(browser, job, opts, tmpOut) {
  await fs.rm(job.rawDir, { recursive: true, force: true });
  await fs.mkdir(job.rawDir, { recursive: true });
  const size = { width: opts.width, height: opts.height };
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: 1, recordVideo: { dir: job.rawDir, size } });
  let rawPath;
  try {
    const page = await openSlide(context, job);
    await page.waitForTimeout(600); // a stable stretch of the sync field
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => { window.__start(); r(); })));
    await page.waitForTimeout(Math.ceil(job.duration * 1000) + 700);
    rawPath = await page.video().path();
  } finally {
    await context.close(); // flushes the recording
  }
  const sig = await frameSignature(rawPath);
  const firstSync = sig.findIndex(isSync);
  if (firstSync < 0) throw new Error('sync field not found in the recording');
  const startIdx = sig.findIndex((f, i) => i > firstSync && !isSync(f));
  if (startIdx < 0) throw new Error('slide never started in the recording');
  const trimStart = sig[startIdx].t;
  const recorded = sig[sig.length - 1].t - trimStart;
  await run('ffmpeg', [
    '-v', 'error', '-y', '-ss', trimStart.toFixed(3), '-i', rawPath,
    '-vf', `fps=${opts.fps},tpad=stop_mode=clone:stop_duration=2,format=yuv420p`,
    '-frames:v', String(job.frames), '-an', '-g', String(opts.fps * 2), ...VP9, tmpOut,
  ]);
  await fs.rm(job.rawDir, { recursive: true, force: true });
  if (recorded < job.duration - 0.05) console.warn(`! ${job.video}/${job.id}: recording tail was ${(job.duration - recorded).toFixed(2)} s short; held the last frame`);
  return { trimStart: round3(trimStart) };
}

/* ---------- Render one scene ---------- */

async function render(browser, job, opts) {
  await fs.mkdir(path.dirname(job.out), { recursive: true });
  const tmpOut = `${job.out.replace(/\.webm$/, '')}.part.webm`;
  const { trimStart } = await (opts.capture === 'record'
    ? captureRecord(browser, job, opts, tmpOut)
    : captureFrames(browser, job, opts, tmpOut)
  ).catch(async (err) => {
    await fs.rm(tmpOut, { force: true });
    await fs.rm(job.rawDir, { recursive: true, force: true });
    await fs.rmdir(path.dirname(job.rawDir)).catch(() => {}); // .raw, if now empty
    throw err;
  });
  await fs.rm(job.out, { force: true });
  await fs.rename(tmpOut, job.out);

  const probe = JSON.parse(await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_frames',
    '-show_entries', 'stream=nb_read_frames,width,height:format=duration', '-of', 'json', job.out]));
  const probedFrames = Number(probe.streams?.[0]?.nb_read_frames);
  if (probedFrames !== job.frames) throw new Error(`expected ${job.frames} frames, wrote ${probedFrames}`);
  const sidecar = {
    hash: job.hash, kind: job.slide.kind, duration: round3(job.duration), frames: job.frames, fps: opts.fps,
    width: opts.width, height: opts.height, trimStart, capture: opts.capture,
    audio: round3(job.audio), estimated: job.estimated, cues: job.slide.cues ?? null,
    probedDuration: Number(probe.format?.duration),
  };
  await fs.writeFile(job.sidecar, `${JSON.stringify(sidecar, null, 2)}\n`);
  return sidecar;
}

/* ---------- Main ---------- */

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const version = await rendererVersion();
  const jobs = await planScenes(opts, version);
  if (!jobs.length) { console.log('No slide scenes matched.'); return; }

  const todo = [];
  for (const job of jobs) {
    if (!opts.force && (await exists(job.out)) && (await exists(job.sidecar))) {
      const side = await readJson(job.sidecar).catch(() => null);
      if (side && side.hash === job.hash) { console.log(`= ${job.video}/${job.id} cached (${job.duration.toFixed(3)} s)`); continue; }
    }
    todo.push(job);
  }
  if (!todo.length) return;

  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  let failed = 0;
  try {
    const queue = [...todo];
    const worker = async () => {
      for (let job = queue.shift(); job; job = queue.shift()) {
        const t0 = Date.now();
        try {
          const res = await render(browser, job, opts);
          const cueNote = res.cues ? `, cued ${res.cues.filter((c) => c != null).length}/${res.cues.length} items` : '';
          console.log(`✓ ${job.video}/${job.id} ${res.kind} ${res.duration.toFixed(3)} s = ${res.frames} frames @ ${res.fps} (probed ${res.probedDuration.toFixed(3)} s${job.estimated ? ', estimated' : ''}${cueNote}) in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
        } catch (err) {
          failed++;
          console.error(`✗ ${job.video}/${job.id}: ${err.message.split('\n')[0]}`);
          if (/ffmpeg-win64|playwright install ffmpeg/i.test(err.message)) console.error('  --capture record needs Playwright\'s ffmpeg ("npx playwright install ffmpeg"); the default --capture frames does not.');
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(opts.concurrency, todo.length) }, worker));
  } finally {
    await browser.close();
  }
  if (failed) { console.error(`${failed} slide(s) failed`); process.exitCode = 1; }
}

main().catch((err) => { console.error(err.stack || String(err)); process.exit(1); });
