// Whole pipeline for one or all videos: tts -> slides -> capture -> assemble -> verify.
//
//   node run.mjs [--video x[,y]] [--scene id[,id]] [--force] [--draft] [--skip slides,capture,verify]
//                [--provider edge|cartesia] [--width 1280 --height 720] [--crf 25]
//
// slides.mjs and capture.mjs run when present (skipped with a warning otherwise). With --draft a failed
// slides/capture step only warns, and assemble stands in navy cards for clips that are missing.
import fs from 'node:fs';
import path from 'node:path';
import { VIDEO_SCRIPTS, listArg, parseArgs, runNodeScript } from './lib.mjs';

const args = parseArgs();
const skip = listArg(args.skip) || new Set();
const draft = !!args.draft;

const pass = (...keys) => keys.flatMap((k) => (args[k] === undefined ? [] : args[k] === true ? [`--${k}`] : [`--${k}`, String(args[k])]));

const steps = [
  { name: 'tts', script: 'tts.mjs', argv: pass('video', 'scene', 'force', 'provider'), required: true },
  { name: 'slides', script: 'slides.mjs', argv: pass('video', 'scene', 'force', 'width', 'height'), optional: true },
  { name: 'capture', script: 'capture.mjs', argv: pass('video', 'scene', 'force'), optional: true },
  { name: 'assemble', script: 'assemble.mjs', argv: pass('video', 'scene', 'force', 'draft', 'width', 'height', 'crf'), required: true },
  { name: 'verify', script: 'verify.mjs', argv: pass('video', 'width', 'height') },
];

const results = [];
let exitCode = 0;
for (const step of steps) {
  if (skip.has(step.name)) { results.push([step.name, 'skipped (--skip)']); continue; }
  if (!fs.existsSync(path.join(VIDEO_SCRIPTS, step.script))) {
    console.warn(`\nrun: ${step.script} not found; skipping ${step.name}.`);
    results.push([step.name, 'skipped (script missing)']);
    continue;
  }
  console.log(`\n=== ${step.name}: node ${step.script} ${step.argv.join(' ')}`);
  const t0 = Date.now();
  const code = await runNodeScript(step.script, step.argv);
  const secs = ((Date.now() - t0) / 1000).toFixed(0);
  if (code === 0) { results.push([step.name, `ok (${secs} s)`]); continue; }
  results.push([step.name, `failed with exit code ${code} (${secs} s)`]);
  if (step.optional && draft) { console.warn(`run: ${step.name} failed; continuing because of --draft.`); continue; }
  exitCode = 1;
  if (step.name !== 'verify') break; // nothing downstream can succeed
}

console.log('\nrun summary');
for (const [name, status] of results) console.log(`  ${name.padEnd(9)} ${status}`);
process.exit(exitCode);
