// Narration: scenes/<video>.json -> .video-cache/audio/<video>/<id>.mp3 + <id>.json
//
//   node tts.mjs [--video x[,y]] [--scene id[,id]] [--force] [--provider edge|cartesia]
//
// Provider: Cartesia when CARTESIA_API_KEY is set (voice CARTESIA_VOICE_ID, model CARTESIA_MODEL or sonic-2),
// otherwise Edge TTS (msedge-tts) with the manifest's voice. One provider per video: cached audio from another
// provider is regenerated. Durations always come from ffprobe.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_RATE, DEFAULT_VOICE, cachePaths, ensureDir, ffprobeDuration, listArg, loadManifests, parseArgs, pool,
  readAudioMeta, retry, sha256, splitSentences, table,
} from './lib.mjs';

const args = parseArgs();
const force = !!args.force;
const sceneFilter = listArg(args.scene);

const CARTESIA_KEY = process.env.CARTESIA_API_KEY?.trim() || '';
const providerArg = (args.provider || process.env.VIDEO_TTS_PROVIDER || '').toString().toLowerCase();
const provider = providerArg === 'edge' ? 'edge' : providerArg === 'cartesia' || CARTESIA_KEY ? 'cartesia' : 'edge';

const CARTESIA = {
  url: 'https://api.cartesia.ai/tts/bytes',
  version: process.env.CARTESIA_VERSION || '2025-04-16',
  model: process.env.CARTESIA_MODEL || 'sonic-2',
  voiceId: process.env.CARTESIA_VOICE_ID?.trim() || '',
};


// ------------------------------------------------------------ speech normalisation (audio only; captions keep the original)

const UNIT = { l: 'lakh', lakh: 'lakh', lakhs: 'lakh', lac: 'lakh', cr: 'crore', crore: 'crore', crores: 'crore', k: 'thousand' };
// "104201" -> "1 0 4, 2 0 1"; a year-like group ("2024") is read as a number; hyphen groups get a pause.
function spellDigits(d) {
  const groups = [];
  for (const g of d.split('-').filter(Boolean)) {
    if (/^(19|20)\d\d$/.test(g)) { groups.push(g); continue; }
    if (g.length <= 4) { groups.push(g.split('').join(' ')); continue; }
    const chunks = g.match(/\d{1,3}/g);
    if (chunks.length > 1 && chunks.at(-1).length === 1) chunks.splice(-2, 2, chunks.at(-2) + chunks.at(-1));
    groups.push(...chunks.map((c) => c.split('').join(' ')));
  }
  return groups.join(', ');
}

export function forSpeech(text) {
  let s = text;
  // ₹2.84 L, Rs 1.2 Cr, INR 50K -> "2.84 lakh rupees"
  s = s.replace(/(?:₹|\bRs\.?|\bINR)\s?(\d[\d,]*(?:\.\d+)?)\s?(L|lakhs?|lac|Cr|cr|crores?|K|k)(?=$|[\s,;:.!?)])/g,
    (_, n, u) => `${n} ${UNIT[u.toLowerCase()]} rupees`);
  // ₹12,500 -> "12,500 rupees"
  s = s.replace(/(?:₹|\bRs\.?|\bINR)\s?(\d[\d,]*(?:\.\d+)?)/g, (_, n) => `${n} rupees`);
  // Reference numbers: CLM-104201, POL-2024-00017 -> "C L M, 1 0 4, 2 0 1"
  s = s.replace(/\b([A-Z]{2,5})-(\d[\d-]{2,}\d)\b/g, (_, p, d) => `${p.split('').join(' ')}, ${spellDigits(d)}`);
  s = s
    .replace(/\be\.g\.,?/gi, 'for example')
    .replace(/\bi\.e\.,?/gi, 'that is')
    .replace(/\bvs\.?(?=\s)/gi, 'versus')
    .replace(/\bapprox\.(?=\s)/gi, 'approximately')
    .replace(/(\d)\s?[x×]\s?7\b/g, '$1 by 7')
    .replace(/\s*&\s*/g, ' and ')
    .replace(/\s*[·•|]\s*/g, ', ')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
  return s;
}

// Edge drops the stream on a raw or &apos; apostrophe when word boundaries are on; the numeric entity works.
const xmlEscape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/['’]/g, '&#39;');

// ------------------------------------------------------------ providers

class RetryableError extends Error {}

async function synthEdge(text, voice, rate) {
  const { MsEdgeTTS, OUTPUT_FORMAT } = await import('msedge-tts');
  const tts = new MsEdgeTTS({ connectionTimeoutMs: 15000, synthesisTimeoutMs: 45000 });
  try {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3, { wordBoundaryEnabled: true });
    const { audioStream, metadataStream } = tts.toStream(xmlEscape(text), { rate });
    const chunks = [];
    let meta = '';
    metadataStream?.on('data', (d) => { meta += d.toString(); });
    metadataStream?.on('error', () => {});
    audioStream.on('data', (d) => chunks.push(d));
    await new Promise((resolve, reject) => {
      audioStream.once('end', resolve);
      audioStream.once('error', reject);
      audioStream.once('close', () => setTimeout(resolve, 0));
    });
    const audio = Buffer.concat(chunks);
    if (audio.length < 2000) throw new RetryableError(`Edge TTS returned ${audio.length} bytes`);
    const words = parseEdgeWords(meta);
    return { audio, words };
  } catch (e) {
    throw e instanceof RetryableError ? e : new RetryableError(`Edge TTS: ${e?.message || e}`);
  } finally {
    try { tts.close(); } catch { /* already closed */ }
  }
}

/** The metadata stream is a series of JSON documents; pull out WordBoundary entries as { text, start, end } seconds. */
function parseEdgeWords(raw) {
  const words = [];
  let depth = 0, inStr = false, esc = false, startIdx = -1;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '{') { if (depth++ === 0) startIdx = i; }
    else if (c === '}' && --depth === 0) {
      try {
        for (const m of JSON.parse(raw.slice(startIdx, i + 1)).Metadata || []) {
          if (m.Type !== 'WordBoundary') continue;
          const s = m.Data.Offset / 1e7;
          words.push({ text: m.Data.text?.Text ?? '', start: s, end: s + m.Data.Duration / 1e7 });
        }
      } catch { /* ignore a malformed document */ }
    }
  }
  return words.sort((a, b) => a.start - b.start);
}

async function synthCartesia(text) {
  let res;
  try {
    res = await fetch(CARTESIA.url, {
      method: 'POST',
      headers: { 'X-API-Key': CARTESIA_KEY, 'Cartesia-Version': CARTESIA.version, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model_id: CARTESIA.model,
        transcript: text,
        voice: { mode: 'id', id: CARTESIA.voiceId },
        output_format: { container: 'mp3', sample_rate: 44100, bit_rate: 128000 },
        language: 'en',
      }),
      signal: AbortSignal.timeout(90000),
    });
  } catch (e) {
    throw new RetryableError(`Cartesia network error: ${e?.cause?.code || e?.name || 'unknown'}`);
  }
  if (!res.ok) {
    const body = (await res.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 200);
    const msg = `Cartesia HTTP ${res.status}${body ? `: ${body}` : ''}`;
    if (res.status === 429 || res.status >= 500) {
      const err = new RetryableError(msg);
      const ra = parseFloat(res.headers.get('retry-after') || '');
      if (Number.isFinite(ra)) err.retryAfterMs = Math.min(60000, ra * 1000);
      throw err;
    }
    throw new Error(msg); // 4xx other than 429: not retryable (bad key, bad voice id, bad request)
  }
  const audio = Buffer.from(await res.arrayBuffer());
  if (audio.length < 2000) throw new RetryableError(`Cartesia returned ${audio.length} bytes`);
  return { audio, words: null };
}

// ------------------------------------------------------------ timing

/**
 * Map Edge word boundaries onto our sentence split. Each caption sentence i is spoken as spoken[i];
 * a word is located in the joined spoken text by a forward search, which tells us its sentence and offset.
 */
function sentenceTimings(captionSentences, spokenSentences, words, duration) {
  const ranges = [];
  let pos = 0;
  for (const sp of spokenSentences) { ranges.push([pos, pos + sp.length]); pos += sp.length + 1; }
  const full = spokenSentences.join(' ');
  const lower = full.toLowerCase();
  const out = captionSentences.map((text, i) => ({ text, spoken: spokenSentences[i], start: null, end: null, words: [] }));

  if (words && words.length) {
    let cursor = 0;
    for (const w of words) {
      const needle = w.text.toLowerCase().trim();
      if (!needle) continue;
      const at = lower.indexOf(needle, cursor);
      if (at < 0 || at - cursor > 80) continue;
      cursor = at + needle.length;
      const si = ranges.findIndex(([a, b]) => at >= a && at < b + 1);
      if (si < 0) continue;
      const s = out[si];
      s.words.push({ p: at - ranges[si][0], s: +w.start.toFixed(3), e: +w.end.toFixed(3) });
      s.start = s.start === null ? w.start : Math.min(s.start, w.start);
      s.end = s.end === null ? w.end : Math.max(s.end, w.end);
    }
  }
  const timed = out.filter((s) => s.start !== null).length;
  if (timed === out.length) {
    for (const s of out) { s.start = +s.start.toFixed(3); s.end = +s.end.toFixed(3); }
    return { method: 'words', sentences: out };
  }
  // Proportional by character count across the audio, with a small pause weight between sentences.
  const PAUSE = 6;
  const lead = 0.05;
  const span = Math.max(0.1, duration - lead - 0.15);
  const total = captionSentences.reduce((n, s) => n + s.length, 0) + PAUSE * (captionSentences.length - 1);
  let acc = 0;
  for (const s of out) {
    s.start = +(lead + (acc / total) * span).toFixed(3);
    acc += s.text.length;
    s.end = +(lead + (acc / total) * span).toFixed(3);
    acc += PAUSE;
    s.words = [];
  }
  return { method: 'proportional', sentences: out };
}

// ------------------------------------------------------------ main

function fail(msg) { console.error(`tts: ${msg}`); process.exit(1); }

async function main() {
  if (provider === 'cartesia') {
    if (!CARTESIA_KEY) fail('Cartesia was requested but CARTESIA_API_KEY is not set.');
    if (!CARTESIA.voiceId) fail('CARTESIA_API_KEY is set but CARTESIA_VOICE_ID is not. Set a Cartesia voice id, or run with --provider edge.');
  }
  const manifests = loadManifests(args.video);
  const jobs = [];
  for (const m of manifests) {
    const voice = provider === 'cartesia' ? `${CARTESIA.model}:${CARTESIA.voiceId}` : m.voice || DEFAULT_VOICE;
    const rate = provider === 'cartesia' ? '' : m.rate || DEFAULT_RATE;
    const narrated = m.scenes.filter((s) => s.narration.trim());
    let selected = sceneFilter ? narrated.filter((s) => sceneFilter.has(s.id)) : narrated;
    if (sceneFilter) {
      // Never leave one video with audio from two providers.
      const mixed = narrated.some((s) => { const a = readAudioMeta(m.video, s.id); return a && a.provider !== provider; });
      if (mixed) {
        console.warn(`tts: ${m.video} has cached audio from another provider; regenerating every scene so the voice stays consistent.`);
        selected = narrated;
      }
    }
    for (const scene of selected) {
      const captions = splitSentences(scene.narration);
      const spoken = captions.map(forSpeech);
      const spokenText = spoken.join(' ');
      const hash = sha256([provider, voice, rate, spokenText].join('\n'));
      jobs.push({ video: m.video, scene, voice, rate, captions, spoken, spokenText, hash });
    }
  }
  if (jobs.length === 0) { console.log('tts: nothing to narrate.'); return; }

  const label = provider === 'cartesia' ? `Cartesia ${CARTESIA.model}` : 'Edge TTS';
  console.log(`tts: ${jobs.length} narrated scene(s), provider ${label}`);
  const rows = [];
  // Edge drops streams under parallel load; one at a time is reliable (override with EDGE_TTS_CONCURRENCY).
  await pool(jobs, provider === 'cartesia' ? 2 : Number(process.env.EDGE_TTS_CONCURRENCY ?? 1), async (job) => {
    const dir = ensureDir(cachePaths(job.video).audio);
    const mp3 = path.join(dir, `${job.scene.id}.mp3`);
    const jsonFile = path.join(dir, `${job.scene.id}.json`);
    const cached = readAudioMeta(job.video, job.scene.id);
    if (!force && cached && cached.hash === job.hash && fs.existsSync(mp3)) {
      rows.push([job.video, job.scene.id, 'cached', cached.duration.toFixed(2), cached.timing || '']);
      return;
    }
    // Edge throttles bursts: leave a gap between requests (EDGE_TTS_GAP_MS, default 2500).
    const synth = async () => { if (provider !== 'cartesia') await new Promise((r) => setTimeout(r, Number(process.env.EDGE_TTS_GAP_MS ?? 2500))); return provider === 'cartesia' ? synthCartesia(job.spokenText) : synthEdge(job.spokenText, job.voice, job.rate); };
    const { audio, words } = await retry(synth, {
      retries: 6,
      baseMs: provider === 'cartesia' ? 1000 : 4000,
      label: `${job.video}/${job.scene.id}`,
      shouldRetry: (e) => e instanceof RetryableError,
    });
    const tmp = `${mp3}.tmp.mp3`;
    fs.writeFileSync(tmp, audio);
    const duration = await ffprobeDuration(tmp);
    fs.renameSync(tmp, mp3);
    const { method, sentences } = sentenceTimings(job.captions, job.spoken, words, duration);
    const meta = {
      hash: job.hash,
      duration: +duration.toFixed(3),
      voice: job.voice,
      provider,
      rate: job.rate || undefined,
      narration: job.scene.narration,
      spoken: job.spokenText,
      timing: method,
      sentences,
      words: words ? words.map((w) => ({ t: w.text, s: +w.start.toFixed(3), e: +w.end.toFixed(3) })) : undefined,
    };
    fs.writeFileSync(jsonFile, `${JSON.stringify(meta, null, 1)}\n`);
    rows.push([job.video, job.scene.id, 'new', duration.toFixed(2), method]);
  });
  rows.sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1]));
  table(['video', 'scene', 'audio', 'seconds', 'timing'], rows);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => fail(e.message));
