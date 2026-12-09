// Verification of public/video/<video>.* : streams, timing, black frames, silence, loudness, captions, player JSON,
// plus a contact sheet at .video-cache/verify/<video>-contact.jpg (one labelled frame from the middle of every scene).
//
//   node verify.mjs [--video x[,y]] [--width 1280 --height 720]
import fs from 'node:fs';
import path from 'node:path';
import {
  FPS, LEAD_IN, PUBLIC_VIDEO_DIR, REPO_ROOT, cachePaths, captionFont, ensureDir, expectedTotal, ffprobeJson, fmt,
  loadManifests, parseArgs, pool, rel, run, table, timeline,
} from './lib.mjs';

const args = parseArgs();
const W = parseInt(args.width, 10) || 1280;
const H = parseInt(args.height, 10) || 720;

const parseTs = (s) => { const [h, m, rest] = s.split(':'); return +h * 3600 + +m * 60 + parseFloat(rest); };

function parseVtt(text) {
  const errors = [];
  const lines = text.replace(/\r/g, '').split('\n');
  if (!lines[0].startsWith('WEBVTT')) errors.push('missing WEBVTT header');
  const cues = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^(\d{2}:\d{2}:\d{2}\.\d{3}) --> (\d{2}:\d{2}:\d{2}\.\d{3})/.exec(lines[i]);
    if (!m) { if (lines[i].includes('-->')) errors.push(`bad timing line ${i + 1}`); continue; }
    const body = [];
    for (let j = i + 1; j < lines.length && lines[j].trim(); j++) body.push(lines[j]);
    cues.push({ start: parseTs(m[1]), end: parseTs(m[2]), lines: body });
  }
  cues.forEach((c, i) => {
    if (!(c.end > c.start)) errors.push(`cue ${i + 1} ends before it starts`);
    if (i && c.start < cues[i - 1].start) errors.push(`cue ${i + 1} starts before cue ${i}`);
    if (i && c.start < cues[i - 1].end - 0.001) errors.push(`cue ${i + 1} overlaps cue ${i}`);
    if (!c.lines.length) errors.push(`cue ${i + 1} is empty`);
    if (c.lines.length > 2) errors.push(`cue ${i + 1} has ${c.lines.length} lines`);
  });
  return { cues, errors };
}

async function contactSheet(video, tl, mp4, font) {
  const out = path.join(ensureDir(cachePaths(video).verify), `${video}-contact.jpg`);
  const dir = ensureDir(path.join(cachePaths(video).verify, `${video}-frames`));
  for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f));
  const tw = 384;
  const th = Math.round((tw * H) / W / 2) * 2;
  await pool(tl, 4, async (x, i) => {
    const t = x.start + x.duration / 2;
    const label = path.join(dir, `label_${String(i).padStart(3, '0')}.txt`);
    fs.writeFileSync(label, `${x.scene.id}  ${fmt.clock(t)}`);
    await run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-ss', t.toFixed(3), '-i', mp4, '-frames:v', '1',
      '-vf', `scale=${tw}:${th},drawtext=fontfile=${font}:textfile=${rel(label)}:expansion=none:fontsize=18:fontcolor=white:box=1:boxcolor=black@0.65:boxborderw=6:x=10:y=h-th-10`,
      path.join(dir, `frame_${String(i).padStart(3, '0')}.png`)]);
  });
  const cols = Math.min(4, tl.length);
  const rows = Math.ceil(tl.length / cols);
  await run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-framerate', '1', '-i', path.join(dir, 'frame_%03d.png'),
    '-vf', `tile=${cols}x${rows}:padding=6:margin=6:color=0x1A1D21`, '-frames:v', '1', '-q:v', '3', '-update', '1', out]);
  return out;
}

async function verifyVideo(m) {
  const video = m.video;
  const p = cachePaths(video);
  const rows = [];
  const add = (check, ok, detail) => rows.push([check, ok === true ? 'PASS' : ok === false ? 'FAIL' : ok, detail]);

  if (!fs.existsSync(p.finalMp4)) { add('mp4 exists', false, `${rel(p.finalMp4)} not found; run assemble.mjs`); return rows; }
  const tl = timeline(m);
  const expected = expectedTotal(tl);

  // Streams
  const probe = await ffprobeJson(p.finalMp4);
  const v = probe.streams.find((s) => s.codec_type === 'video');
  const a = probe.streams.find((s) => s.codec_type === 'audio');
  const dur = parseFloat(probe.format.duration);
  const size = parseInt(probe.format.size, 10);
  add('video stream', v?.codec_name === 'h264' && v.pix_fmt === 'yuv420p', v ? `${v.codec_name} ${v.profile} ${v.pix_fmt}` : 'none');
  add('audio stream', a?.codec_name === 'aac', a ? `${a.codec_name} ${a.sample_rate} Hz ${a.channels} ch ${Math.round(a.bit_rate / 1000)} kb/s` : 'none');
  const [fn, fd] = (v?.avg_frame_rate || '0/1').split('/').map(Number);
  add('frame rate', Math.abs(fn / fd - FPS) < 0.01, `${(fn / fd).toFixed(3)} fps`);
  add('frame size', v?.width === W && v?.height === H, `${v?.width}x${v?.height}`);
  add('duration', Math.abs(dur - expected) < 0.15, `${dur.toFixed(2)} s (expected ${expected.toFixed(2)} s = scenes - crossfades)`);
  const aDur = parseFloat(a?.duration ?? dur);
  const vDur = parseFloat(v?.duration ?? dur);
  add('A/V length', Math.abs(aDur - vDur) < 0.1, `video ${vDur.toFixed(2)} s, audio ${aDur.toFixed(2)} s`);
  const mbPerMin = size / 1048576 / (dur / 60);
  add('size', 'INFO', `${fmt.mb(size)}, ${Math.round(probe.format.bit_rate / 1000)} kb/s, ${mbPerMin.toFixed(2)} MB/min`);

  // Black stretches, silence and loudness in one decode
  const { stderr } = await run('ffmpeg', ['-hide_banner', '-nostats', '-i', p.finalMp4,
    '-vf', 'blackdetect=d=0.5:pix_th=0.05', '-af', 'silencedetect=n=-45dB:d=1.2,ebur128=framelog=quiet:peak=true', '-f', 'null', '-']);
  const blacks = [...stderr.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map((x) => [+x[1], +x[2]]);
  const badBlack = blacks.filter(([s, e]) => s > 0.6 && e < dur - 0.7);
  add('black frames', badBlack.length === 0, badBlack.length ? badBlack.map(([s, e]) => `${s.toFixed(1)}-${e.toFixed(1)} s`).join(', ') : `none mid-video (${blacks.length} at the edges)`);

  const silStarts = [...stderr.matchAll(/silence_start: ([\d.]+)/g)].map((x) => +x[1]);
  const silEnds = [...stderr.matchAll(/silence_end: ([\d.]+)/g)].map((x) => +x[1]);
  const silences = silStarts.map((s, i) => [s, silEnds[i] ?? dur]);
  // A silence that eats into a narration window means missing or broken audio.
  const windows = tl.filter((x) => x.audio).map((x) => [x.scene.id, x.start + LEAD_IN, x.start + LEAD_IN + x.audio.duration]);
  const suspicious = silences.filter(([s, e]) => windows.some(([, ws, we]) => Math.min(e, we) - Math.max(s, ws) > 1.0));
  const narratedShare = windows.reduce((n, [, s, e]) => n + (e - s), 0) / dur;
  add('silence', suspicious.length === 0 ? true : 'WARN',
    suspicious.length ? `quiet inside narration at ${suspicious.map(([s, e]) => `${s.toFixed(1)}-${e.toFixed(1)} s`).join(', ')}`
      : `${silences.length} pause(s) > 1.2 s, all outside narration; narration covers ${(narratedShare * 100).toFixed(0)}%`);
  const lufs = parseFloat(/Integrated loudness:\s+I:\s+(-?[\d.]+) LUFS/.exec(stderr)?.[1]);
  const tp = parseFloat(/True peak:\s+Peak:\s+(-?[\d.]+) dBFS/.exec(stderr)?.[1] ?? /Peak:\s+(-?[\d.]+) dBFS/.exec(stderr)?.[1]);
  add('loudness', Math.abs(lufs + 16) <= 1.5 ? true : 'WARN', `${lufs} LUFS integrated (target -16)${Number.isFinite(tp) ? `, peak ${tp} dBFS` : ''}`);

  // Captions
  if (fs.existsSync(p.finalVtt)) {
    const { cues, errors } = parseVtt(fs.readFileSync(p.finalVtt, 'utf8'));
    const lastEnd = cues.at(-1)?.end ?? 0;
    if (lastEnd > dur) errors.push(`last cue ends at ${lastEnd.toFixed(2)} s, after the video (${dur.toFixed(2)} s)`);
    const longLine = Math.max(0, ...cues.flatMap((c) => c.lines.map((l) => l.length)));
    const narrated = tl.filter((x) => x.audio).length;
    if (narrated && !cues.length) errors.push('no cues although scenes are narrated');
    add('captions', errors.length === 0, errors.length ? errors.slice(0, 3).join('; ') : `${cues.length} cues, last ends ${lastEnd.toFixed(2)} s, longest line ${longLine} chars`);
  } else add('captions', false, `${rel(p.finalVtt)} missing`);

  // Player JSON
  if (fs.existsSync(p.finalJson)) {
    const errors = [];
    let j;
    try { j = JSON.parse(fs.readFileSync(p.finalJson, 'utf8')); } catch (e) { errors.push(`invalid JSON: ${e.message}`); }
    if (j) {
      for (const k of ['video', 'portal', 'title', 'src', 'poster', 'captions', 'duration', 'chapters', 'tabs']) if (!(k in j)) errors.push(`missing ${k}`);
      if (Math.abs(j.duration - dur) > 0.06) errors.push(`duration ${j.duration} vs ${dur.toFixed(2)}`);
      const inc = (list, name) => (list || []).forEach((c, i) => {
        if (!(c.start >= 0 && c.start < dur)) errors.push(`${name} ${i + 1} start ${c.start} outside 0-${dur.toFixed(2)}`);
        if (i && !(c.start > list[i - 1].start)) errors.push(`${name} ${i + 1} not after ${name} ${i}`);
      });
      inc(j.chapters, 'chapter');
      inc(j.tabs, 'tab');
      for (const k of ['src', 'poster', 'captions']) {
        const f = path.join(PUBLIC_VIDEO_DIR, '..', j[k] || '');
        if (!j[k] || !fs.existsSync(f)) errors.push(`${k} ${j[k]} not found under public/`);
      }
    }
    add('player json', errors.length === 0, errors.length ? errors.slice(0, 3).join('; ') : `${j.chapters.length} chapters, ${j.tabs.length} tabs, increasing and in range`);
  } else add('player json', false, `${rel(p.finalJson)} missing`);

  // Poster
  if (fs.existsSync(p.finalJpg)) {
    const pp = await ffprobeJson(p.finalJpg);
    const s = pp.streams[0];
    add('poster', s.width === W && s.height === H, `${s.width}x${s.height}, ${(fs.statSync(p.finalJpg).size / 1024).toFixed(0)} KB`);
  } else add('poster', false, `${rel(p.finalJpg)} missing`);

  const sheet = await contactSheet(video, tl, p.finalMp4, captionFont('semibold'));
  add('contact sheet', 'INFO', rel(sheet));
  return rows;
}

async function main() {
  process.chdir(REPO_ROOT);
  const manifests = loadManifests(args.video);
  let failed = false;
  for (const m of manifests) {
    console.log(`\nverify ${m.video}`);
    let rows;
    try { rows = await verifyVideo(m); } catch (e) { rows = [['verify', 'FAIL', e.message.split('\n')[0]]]; }
    table(['check', 'result', 'detail'], rows);
    if (rows.some((r) => r[1] === 'FAIL')) failed = true;
  }
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(`verify: ${e.message}`); process.exit(1); });
