// Assembly: narration + slide/app clips -> per-scene segments -> public/video/<video>.{mp4,vtt,jpg,json}
//
//   node assemble.mjs [--video x[,y]] [--width 1280 --height 720] [--crf 25] [--draft] [--force] [--scene id[,id]]
//
// --draft   substitute a navy card for any missing clip (timing preview); without it a missing clip is an error.
// --force   rebuild every segment; --scene rebuilds just those segments. The final join always runs.
import fs from 'node:fs';
import path from 'node:path';
import {
  CROSSFADE, FPS, LEAD_IN, REPO_ROOT, cachePaths, captionFont, ensureDir, expectedTotal, ffprobeDuration, fileStamp,
  fmt, listArg, loadManifests, parseArgs, pool, rel, run, sha256, table, timeline,
} from './lib.mjs';

const SEGMENT_VERSION = 3;          // bump when the segment recipe changes
const BATCH = 12;                   // segments per xfade pass; longer videos are joined in batches
const NAVY = '0x082C45';            // --brand-primary-pressed
const BAR = '0x0B3C5D';             // --brand-primary
const LOUDNESS = { I: -16, TP: -1.5, LRA: 11 };

const args = parseArgs();
const W = parseInt(args.width, 10) || 1280;
const H = parseInt(args.height, 10) || 720;
const CRF = Number.isFinite(parseFloat(args.crf)) ? parseFloat(args.crf) : 25;
const SEG_CRF = Math.max(10, CRF - 10); // intermediates stay well above final quality
const draft = !!args.draft;
const force = !!args.force;
const rebuild = listArg(args.scene);

const n6 = (x) => x.toFixed(6);

// ------------------------------------------------------------ segments

function clipFor(video, scene) {
  const p = cachePaths(video);
  return path.join(scene.type === 'slide' ? p.slides : p.footage, `${scene.id}.webm`);
}

function sceneTitle(scene) {
  return scene.slide?.heading || scene.chapter || scene.tab?.label || scene.route || scene.type;
}

/** drawtext argument string. Paths are repo-relative (ffmpeg runs with cwd = repo root) so no drive colons need escaping. */
function drawtext(o) {
  const kv = Object.entries(o).map(([k, v]) => `${k}=${typeof v === 'string' && /[,:'\s()]/.test(v) ? `'${v}'` : v}`);
  return `drawtext=${kv.join(':')}`;
}

async function buildSegment(video, item, ctx) {
  const { scene, duration: L, audio } = item;
  const p = cachePaths(video);
  const out = path.join(p.segments, `${scene.id}.mp4`);
  const sidecar = path.join(p.segments, `${scene.id}.json`);
  const clip = clipFor(video, scene);
  const clipStamp = fileStamp(clip);
  const useCard = !clipStamp; // only reachable in --draft
  const first = item.index === 0;
  const last = item.index === ctx.count - 1;
  const lowerThird = scene.type === 'app' && typeof scene.lowerThird === 'string' && scene.lowerThird.trim() ? scene.lowerThird.trim() : '';

  const key = sha256(JSON.stringify({
    v: SEGMENT_VERSION, W, H, crf: CRF, L, first, last, lowerThird, font: ctx.font,
    clip: useCard ? { card: sceneTitle(scene), type: scene.type } : clipStamp,
    audio: audio ? audio.hash : null,
  }));
  if (!force && !rebuild?.has(scene.id) && fs.existsSync(out)) {
    try { if (JSON.parse(fs.readFileSync(sidecar, 'utf8')).key === key) return 'cached'; } catch { /* rebuild */ }
  }

  const inputs = [];
  const vf = [];
  const fs_ = Math.round(H * 0.032);
  if (useCard) {
    inputs.push('-f', 'lavfi', '-i', `color=c=${NAVY}:s=${W}x${H}:r=${FPS}:d=${n6(L)}`);
    const idFile = path.join(p.segments, `${scene.id}.card-id.txt`);
    const titleFile = path.join(p.segments, `${scene.id}.card-title.txt`);
    const noteFile = path.join(p.segments, `${scene.id}.card-note.txt`);
    fs.writeFileSync(idFile, scene.id);
    fs.writeFileSync(titleFile, sceneTitle(scene));
    fs.writeFileSync(noteFile, `Draft · ${scene.type} clip missing · ${L.toFixed(2)} s`);
    vf.push(`[0:v]setsar=1`,
      drawtext({ fontfile: ctx.font, textfile: rel(idFile), expansion: 'none', fontcolor: 'white', fontsize: Math.round(H * 0.1), x: '(w-text_w)/2', y: '(h/2)-text_h-' + Math.round(H * 0.03) }),
      drawtext({ fontfile: ctx.font, textfile: rel(titleFile), expansion: 'none', fontcolor: 'white@0.92', fontsize: Math.round(H * 0.045), x: '(w-text_w)/2', y: '(h/2)+' + Math.round(H * 0.02) }),
      drawtext({ fontfile: ctx.font, textfile: rel(noteFile), expansion: 'none', fontcolor: 'white@0.6', fontsize: Math.round(H * 0.028), x: '(w-text_w)/2', y: '(h/2)+' + Math.round(H * 0.12) }));
  } else {
    inputs.push('-i', clip);
    vf.push(`[0:v]setpts=PTS-STARTPTS`, `fps=${FPS}`,
      `scale=${W}:${H}:force_original_aspect_ratio=decrease:flags=lanczos`,
      `pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=${NAVY}`, 'setsar=1',
      `tpad=stop_mode=clone:stop_duration=${n6(L)}`, `trim=duration=${n6(L)}`, 'setpts=PTS-STARTPTS');
  }
  if (lowerThird) {
    const ltFile = path.join(p.segments, `${scene.id}.lower.txt`);
    fs.writeFileSync(ltFile, lowerThird);
    const t0 = 0.5;
    const t1 = Math.min(L - 0.3, 4.5);
    const fade = 0.3;
    const padV = Math.round(fs_ * 0.6);
    const padH = Math.round(fs_ * 0.9);
    vf.push(drawtext({
      fontfile: ctx.font, textfile: rel(ltFile), expansion: 'none', fontsize: fs_, fontcolor: 'white',
      box: 1, boxcolor: `${BAR}@0.9`, boxborderw: `${padV}|${padH}`,
      x: Math.round(W * 0.045) + padH, y: Math.round(H * 0.9) - fs_ - padV,
      enable: `between(t,${t0},${t1.toFixed(3)})`,
      alpha: `if(lt(t,${t0 + fade}),(t-${t0})/${fade},if(gt(t,${(t1 - fade).toFixed(3)}),(${t1.toFixed(3)}-t)/${fade},1))`,
    }));
  }
  if (first) vf.push('fade=t=in:st=0:d=0.5');
  if (last) vf.push(`fade=t=out:st=${n6(Math.max(0, L - 0.6))}:d=0.6`);
  vf.push('format=yuv420p');

  const af = [];
  if (audio) {
    inputs.push('-i', path.join(p.audio, `${scene.id}.mp3`));
    af.push('[1:a]aresample=48000', 'aformat=sample_fmts=fltp:channel_layouts=stereo', `adelay=${Math.round(LEAD_IN * 1000)}:all=1`, 'apad');
  } else {
    inputs.push('-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo');
    af.push('[1:a]aformat=sample_fmts=fltp:channel_layouts=stereo');
  }
  af.push(`atrim=duration=${n6(L)}`, 'asetpts=N/SR/TB');
  if (first) af.push('afade=t=in:st=0:d=0.3');
  if (last) af.push(`afade=t=out:st=${n6(Math.max(0, L - 0.5))}:d=0.5`);

  const graph = `${vf.join(',')}[v];${af.join(',')}[a]`;
  const tmp = `${out}.tmp.mp4`;
  await run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...inputs, '-filter_complex', graph,
    '-map', '[v]', '-map', '[a]', '-t', n6(L),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(SEG_CRF), '-pix_fmt', 'yuv420p', '-r', String(FPS), '-g', String(FPS),
    '-c:a', 'alac', '-sample_fmt', 's16p', '-ar', '48000', tmp]);
  const got = await ffprobeDuration(tmp);
  if (Math.abs(got - L) > 1.5 / FPS) throw new Error(`Segment ${video}/${scene.id} came out ${got.toFixed(3)} s, expected ${L.toFixed(3)} s`);
  fs.renameSync(tmp, out);
  fs.writeFileSync(sidecar, JSON.stringify({ key, duration: L, card: useCard }, null, 1));
  return useCard ? 'card' : 'built';
}

// ------------------------------------------------------------ joining

/** xfade/acrossfade chain over inputs 0..n-1 with the given durations. Returns filter parts and output labels. */
function chain(durs, { audio = true } = {}) {
  const parts = [];
  durs.forEach((_, i) => {
    parts.push(`[${i}:v]setpts=PTS-STARTPTS[v${i}]`);
    if (audio) parts.push(`[${i}:a]asetpts=PTS-STARTPTS[a${i}]`);
  });
  let v = 'v0';
  let a = 'a0';
  let acc = durs[0];
  for (let i = 1; i < durs.length; i++) {
    const offset = acc - CROSSFADE;
    parts.push(`[${v}][v${i}]xfade=transition=fade:duration=${CROSSFADE}:offset=${n6(offset)}[vx${i}]`);
    v = `vx${i}`;
    if (audio) { parts.push(`[${a}][a${i}]acrossfade=d=${CROSSFADE}:c1=tri:c2=tri[ax${i}]`); a = `ax${i}`; }
    acc = offset + durs[i];
  }
  return { parts, v, a, total: acc };
}

function audioChain(durs) {
  const parts = durs.map((_, i) => `[${i}:a]asetpts=PTS-STARTPTS[a${i}]`);
  let a = 'a0';
  for (let i = 1; i < durs.length; i++) { parts.push(`[${a}][a${i}]acrossfade=d=${CROSSFADE}:c1=tri:c2=tri[ax${i}]`); a = `ax${i}`; }
  return { parts, a };
}

async function measureLoudness(files, durs) {
  const { parts, a } = audioChain(durs);
  const graph = `${parts.join(';')};[${a}]loudnorm=I=${LOUDNESS.I}:TP=${LOUDNESS.TP}:LRA=${LOUDNESS.LRA}:print_format=json[out]`;
  const { stderr } = await run('ffmpeg', ['-hide_banner', '-nostats', ...files.flatMap((f) => ['-i', f]),
    '-filter_complex', graph, '-map', '[out]', '-vn', '-f', 'null', '-']);
  const json = stderr.slice(stderr.lastIndexOf('{'), stderr.lastIndexOf('}') + 1);
  return JSON.parse(json);
}

async function join(video, tl, outFile) {
  const p = cachePaths(video);
  const segFiles = tl.map((x) => path.join(p.segments, `${x.scene.id}.mp4`));
  const durs = tl.map((x) => x.duration);

  // Loudness: pass 1 measures the joined narration (audio only, cheap); pass 2 applies it linearly during the final encode.
  const m = await measureLoudness(segFiles, durs);
  const loudnorm = `loudnorm=I=${LOUDNESS.I}:TP=${LOUDNESS.TP}:LRA=${LOUDNESS.LRA}`
    + `:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}`
    + `:offset=${m.target_offset}:linear=true:print_format=summary`;

  // Long videos: join consecutive batches into lossless-audio intermediates first, then crossfade the batches.
  let inputs = segFiles;
  let inDurs = durs;
  const tmpFiles = [];
  if (segFiles.length > BATCH) {
    inputs = [];
    inDurs = [];
    for (let b = 0; b * BATCH < segFiles.length; b++) {
      const files = segFiles.slice(b * BATCH, (b + 1) * BATCH);
      const d = durs.slice(b * BATCH, (b + 1) * BATCH);
      const c = chain(d);
      const bf = path.join(p.segments, `_batch${b}.mkv`);
      await run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...files.flatMap((f) => ['-i', f]),
        '-filter_complex', c.parts.join(';'), '-map', `[${c.v}]`, '-map', `[${c.a}]`,
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(SEG_CRF), '-pix_fmt', 'yuv420p', '-r', String(FPS),
        '-c:a', 'pcm_s16le', '-ar', '48000', bf]);
      inputs.push(bf);
      inDurs.push(c.total);
      tmpFiles.push(bf);
    }
  }

  const c = chain(inDurs);
  const graph = `${c.parts.join(';')};[${c.v}]format=yuv420p[vout];[${c.a}]${loudnorm},aresample=48000[aout]`;
  const tmp = `${outFile}.tmp.mp4`;
  await run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...inputs.flatMap((f) => ['-i', f]),
    '-filter_complex', graph, '-map', '[vout]', '-map', '[aout]',
    '-c:v', 'libx264', '-preset', 'slow', '-tune', 'animation', '-crf', String(CRF), '-profile:v', 'high',
    '-pix_fmt', 'yuv420p', '-r', String(FPS), '-g', String(FPS * 5),
    '-c:a', 'aac', '-b:a', '112k', '-ar', '48000', '-ac', '2',
    '-movflags', '+faststart', '-metadata', `title=${video}`, tmp]);
  fs.renameSync(tmp, outFile);
  for (const f of tmpFiles) fs.rmSync(f, { force: true });
  return { loudness: m };
}

// ------------------------------------------------------------ captions

const ts = (t) => {
  const ms = Math.max(0, Math.round(t * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`;
};

/** Split a sentence into cue texts of at most `max` chars, preferring breaks after punctuation and balanced lengths. */
export function splitCue(text, max = 84) {
  const out = [];
  let rest = text.trim();
  while (rest.length > max) {
    const n = Math.ceil(rest.length / max);
    const target = rest.length / n;
    let best = -1;
    let bestScore = Infinity;
    for (let i = Math.floor(target * 0.5); i <= max && i < rest.length; i++) {
      if (rest[i] !== ' ') continue;
      const punct = /[,;:—–)]$/.test(rest.slice(0, i));
      const score = Math.abs(i - target) - (punct ? target * 0.35 : 0);
      if (score < bestScore) { bestScore = score; best = i; }
    }
    if (best < 0) best = rest.lastIndexOf(' ', max) > 0 ? rest.lastIndexOf(' ', max) : max;
    out.push(rest.slice(0, best).trim());
    rest = rest.slice(best).trim();
  }
  if (rest) out.push(rest);
  return out;
}

/** Two balanced lines when a cue is longer than ~42 chars. */
function wrapCue(text, line = 42) {
  if (text.length <= line) return text;
  const mid = text.length / 2;
  let best = -1;
  for (let i = 0; i < text.length; i++) if (text[i] === ' ' && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
  return best < 0 ? text : `${text.slice(0, best)}\n${text.slice(best + 1)}`;
}

/** Time (s, relative to the audio) at a fraction of a caption sentence, using word boundaries when present. */
function timeAt(sent, f) {
  if (f <= 0) return sent.start;
  if (f >= 1) return sent.end;
  if (sent.words?.length && sent.spoken) {
    const pos = f * sent.spoken.length;
    const w = sent.words.find((x) => x.p >= pos - 0.5);
    return w ? w.s : sent.end;
  }
  return sent.start + f * (sent.end - sent.start);
}

function buildVtt(tl, total) {
  const cues = [];
  for (const x of tl) {
    if (!x.audio?.sentences?.length) continue;
    const base = x.start + LEAD_IN;
    const sceneEnd = x.start + x.duration;
    // Merge a very short sentence with its neighbour when the pair still fits one cue ("Abhaya." + "Clear cover, honest claims.").
    const groups = [];
    for (const s of x.audio.sentences) {
      const prev = groups.at(-1);
      const joined = prev ? `${prev.text} ${s.text}` : '';
      if (prev && (joined.length <= 42 || ((prev.text.length < 18 || s.text.length < 18) && joined.length <= 84))) {
        groups[groups.length - 1] = { text: joined, start: prev.start, end: s.end, words: [], spoken: '' };
      } else groups.push(s);
    }
    for (const sent of groups) {
      const parts = splitCue(sent.text);
      let c = 0;
      parts.forEach((part, j) => {
        const c0 = sent.text.indexOf(part, c);
        const c1 = c0 + part.length;
        c = c1;
        const len = sent.text.length;
        const t0 = base + timeAt(sent, c0 / len);
        const t1 = j === parts.length - 1 ? base + sent.end : base + timeAt(sent, c1 / len);
        cues.push({ start: t0, end: Math.min(t1, sceneEnd), text: wrapCue(part) });
      });
    }
  }
  // Hold each cue a little after its words end, but never into the next cue or past the video.
  for (let i = 0; i < cues.length; i++) {
    const next = cues[i + 1]?.start ?? total;
    cues[i].end = Math.min(Math.max(cues[i].end + 0.35, cues[i].start + 0.9), next - 0.04, total - 0.05);
    if (cues[i].end <= cues[i].start) cues[i].end = cues[i].start + 0.2;
  }
  return `WEBVTT\n\n${cues.map((q, i) => `${i + 1}\n${ts(q.start)} --> ${ts(q.end)}\n${q.text}\n`).join('\n')}`;
}

// ------------------------------------------------------------ main

async function assembleVideo(m) {
  const video = m.video;
  const p = cachePaths(video);
  const tl = timeline(m); // throws with a tts hint if narration audio is missing
  const stale = tl.filter((x) => x.audio && x.audio.narration !== undefined && x.audio.narration !== x.scene.narration);
  if (stale.length) {
    throw new Error(`narration changed since the audio was made for ${stale.map((x) => x.scene.id).join(', ')}; run: node tts.mjs --video ${video}`);
  }

  const missing = tl.filter((x) => !fs.existsSync(clipFor(video, x.scene)));
  if (missing.length && !draft) {
    const list = missing.map((x) => `  ${rel(clipFor(video, x.scene))}   (${x.scene.type})`).join('\n');
    throw new Error(`${missing.length} clip(s) missing:\n${list}\n`
      + 'Render them with node slides.mjs / node capture.mjs, or preview timing with --draft.');
  }

  ensureDir(p.segments);
  ensureDir(path.dirname(p.finalMp4));
  const ctx = { count: tl.length, font: captionFont('semibold') };
  const status = {};
  console.log(`assemble ${video}: ${tl.length} scenes, ${W}x${H}, crf ${CRF}${draft ? ', draft' : ''}`);
  await pool(tl, 2, async (x) => { status[x.scene.id] = await buildSegment(video, x, ctx); });

  const t0 = Date.now();
  const { loudness } = await join(video, tl, p.finalMp4);
  const duration = await ffprobeDuration(p.finalMp4);
  const expected = expectedTotal(tl);

  fs.writeFileSync(p.finalVtt, buildVtt(tl, duration));

  // Poster: middle of the first app scene, else the last second of the title slide, else the middle of scene 1.
  const app = tl.find((x) => x.scene.type === 'app');
  const title = tl.find((x) => x.scene.slide?.kind === 'title');
  const posterAt = app ? app.start + app.duration / 2
    : title ? Math.max(title.start, title.start + title.duration - 1)
      : tl[0].duration / 2;
  await run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-ss', posterAt.toFixed(3), '-i', p.finalMp4,
    '-frames:v', '1', '-vf', `scale=${W}:${H}`, '-q:v', '4', '-update', '1', p.finalJpg]);

  const r2 = (x) => Math.round(x * 100) / 100;
  const player = {
    video,
    portal: m.portal,
    title: m.title,
    src: `/video/${video}.mp4`,
    poster: `/video/${video}.jpg`,
    captions: `/video/${video}.vtt`,
    duration: r2(duration),
    chapters: tl.filter((x) => x.scene.chapter).map((x) => ({ title: x.scene.chapter, start: r2(x.start) })),
    tabs: tl.filter((x) => x.scene.tab).map((x) => ({
      label: x.scene.tab.label, href: x.scene.tab.href, summary: x.scene.tab.summary, start: r2(x.start),
    })),
  };
  fs.writeFileSync(p.finalJson, `${JSON.stringify(player, null, 2)}\n`);

  table(['scene', 'type', 'start', 'length', 'segment'], tl.map((x) => [x.scene.id, x.scene.type, fmt.clock(x.start), x.duration.toFixed(2), status[x.scene.id]]));
  const size = fs.statSync(p.finalMp4).size;
  console.log(`  -> ${rel(p.finalMp4)}  ${fmt.clock(duration)} (expected ${expected.toFixed(2)} s, got ${duration.toFixed(2)} s), ${fmt.mb(size)}, `
    + `input loudness ${loudness.input_i} LUFS, join ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  if (tl.some((x) => status[x.scene.id] === 'card')) console.log('  (draft: navy cards stand in for missing clips)');
}

async function main() {
  const manifests = loadManifests(args.video);
  let failed = 0;
  for (const m of manifests) {
    try { await assembleVideo(m); }
    catch (e) { failed++; console.error(`assemble ${m.video}: ${e.message}`); }
  }
  process.exit(failed ? 1 : 0);
}

process.chdir(REPO_ROOT);
main().catch((e) => { console.error(`assemble: ${e.message}`); process.exit(1); });
