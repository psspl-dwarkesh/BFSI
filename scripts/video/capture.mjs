// App footage for `type: "app"` scenes. Each scene runs in its own Edge context: sign in with the persona's
// one-click card (session cached per persona), open the route, wait for the page to settle, then record while the
// scene's steps play. Frames come from the DevTools screencast and are written to the system FFmpeg at a constant
// 30 fps in real time, so the clip is exactly the scene's length.
//
//   node capture.mjs [--video customer] [--scene C04] [--base https://…] [--force] [--concurrency 2] [--headed] [--rehearse]
//   --rehearse: steps marked "submit": true are only hovered, so nothing is saved; clips go to .video-cache/footage-rehearse/ instead of footage/
//
// Scenes of one video run in manifest order, one at a time (they can change shared records); different videos run
// in parallel up to --concurrency.

import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const CACHE = path.join(ROOT, '.video-cache');
const FPS = 30;
const W = 1280;
const H = 720;
const AUDIO_PAD = 0.6;
const MIN_SECONDS = 3;

const args = parseArgs(process.argv.slice(2));
const BASE = (args.base ?? process.env.VIDEO_BASE_URL ?? 'https://abhaya-insurance-prakash-infotech.vercel.app').replace(/\/$/, '');
const FFMPEG = process.env.FFMPEG ?? findFfmpeg();

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[key] = true; else { out[key] = next; i++; }
  }
  return out;
}

function findFfmpeg() {
  // Node cannot spawn the WinGet "Links" shim; resolve the real binary when it is there.
  const links = path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'WinGet', 'Packages');
  if (existsSync(links)) {
    for (const dir of readdirSync(links)) {
      if (!/ffmpeg/i.test(dir)) continue;
      const stack = [path.join(links, dir)];
      while (stack.length) {
        const d = stack.pop();
        for (const e of readdirSync(d, { withFileTypes: true })) {
          const p = path.join(d, e.name);
          if (e.isDirectory()) stack.push(p);
          else if (e.name.toLowerCase() === 'ffmpeg.exe') return p;
        }
      }
    }
  }
  return 'ffmpeg';
}

function loadManifests() {
  const dir = path.join(HERE, 'scenes');
  const files = readdirSync(dir).filter((f) => f.endsWith('.json'))
    .filter((f) => (args.video ? f === `${args.video}.json` : !f.startsWith('_')));
  return files.map((f) => JSON.parse(readFileSync(path.join(dir, f), 'utf8')));
}

function sceneSeconds(video, scene) {
  const meta = path.join(CACHE, 'audio', video, `${scene.id}.json`);
  if (existsSync(meta)) {
    const { duration } = JSON.parse(readFileSync(meta, 'utf8'));
    return Math.max(duration + AUDIO_PAD, scene.minSeconds ?? MIN_SECONDS);
  }
  const words = (scene.narration ?? '').split(/\s+/).filter(Boolean).length;
  console.warn(`  ! ${video}/${scene.id}: no audio yet, estimating ${(words / 2.6).toFixed(1)} s`);
  return Math.max(words / 2.6 + AUDIO_PAD, scene.minSeconds ?? MIN_SECONDS);
}

// ---------------------------------------------------------------- recording page helpers

// A visible cursor (the screencast has none) and the recording-only hides. Injected into every page.
const INIT = `
(() => {
  document.cookie = 'walkthrough=off; path=/';
  const style = () => {
    const s = document.createElement('style');
    s.textContent = \`
      .ui-clock-chip, button[aria-label="Switch role"], button[aria-label="भूमिका बदलें"] { display: none !important; }
      html { scroll-behavior: auto !important; }
      #__rec_cursor { position: fixed; z-index: 2147483647; left: 0; top: 0; width: 1.4rem; height: 1.4rem; pointer-events: none;
        transform: translate(-0.2rem, -0.1rem); transition: transform 60ms linear; filter: drop-shadow(0 0.1rem 0.15rem rgba(0,0,0,.35)); }
      #__rec_cursor.down svg { transform: scale(.88); transform-origin: 20% 10%; }
      #__rec_ring { position: fixed; z-index: 2147483646; width: 2.6rem; height: 2.6rem; margin: -1.3rem 0 0 -1.3rem; border-radius: 50%;
        border: 0.15rem solid rgba(14,124,102,.75); pointer-events: none; opacity: 0; }
      #__rec_ring.go { animation: __rec_ring 520ms ease-out; }
      @keyframes __rec_ring { from { opacity: .9; transform: scale(.4); } to { opacity: 0; transform: scale(1.4); } }
    \`;
    document.documentElement.appendChild(s);
    const c = document.createElement('div');
    c.id = '__rec_cursor';
    c.innerHTML = '<svg viewBox="0 0 24 24" width="100%" height="100%"><path d="M3 2l7.5 19 2.6-7.9L21 10.5z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    const r = document.createElement('div'); r.id = '__rec_ring';
    document.documentElement.appendChild(r);
    document.documentElement.appendChild(c);
    const pos = window.__rec_pos || { x: ${W * 0.62}, y: ${H * 0.55} };
    c.style.left = pos.x + 'px'; c.style.top = pos.y + 'px';
    addEventListener('mousemove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; window.__rec_pos = { x: e.clientX, y: e.clientY }; }, true);
    addEventListener('mousedown', (e) => { c.classList.add('down'); r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; r.classList.remove('go'); void r.offsetWidth; r.classList.add('go'); }, true);
    addEventListener('mouseup', () => c.classList.remove('down'), true);
  };
  if (document.documentElement) style(); else addEventListener('DOMContentLoaded', style);
})();
`;

function locate(page, t) {
  if (!t) throw new Error('step needs a target');
  let loc;
  if (t.role) loc = page.getByRole(t.role, { name: t.name, exact: t.exact ?? false });
  else if (t.label) loc = page.getByLabel(t.label, { exact: t.exact ?? false });
  else if (t.text) loc = page.getByText(t.text, { exact: t.exact ?? false });
  else if (t.placeholder) loc = page.getByPlaceholder(t.placeholder);
  else if (t.css) loc = page.locator(t.css);
  else throw new Error(`unknown target ${JSON.stringify(t)}`);
  if (t.within) loc = page.locator(t.within).locator(loc);
  return loc.nth(t.nth ?? 0);
}

const state = new WeakMap();
async function moveTo(page, x, y, ms = 650) {
  const s = state.get(page) ?? { x: W * 0.62, y: H * 0.55 };
  const steps = Math.max(8, Math.round(ms / 16));
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; // easeInOutCubic
    await page.mouse.move(s.x + (x - s.x) * e, s.y + (y - s.y) * e);
    await page.waitForTimeout(ms / steps);
  }
  state.set(page, { x, y });
}

async function pointAt(page, loc, ms) {
  await loc.scrollIntoViewIfNeeded({ timeout: 8000 }).catch(() => undefined);
  const box = await loc.boundingBox({ timeout: 8000 });
  if (!box) throw new Error('target not visible');
  const x = box.x + Math.min(box.width * 0.5, 160);
  const y = box.y + box.height * 0.55;
  await moveTo(page, x, y, ms);
  return { x, y };
}

async function smoothScroll(page, dy, ms = 1100) {
  await page.evaluate(async ({ dy, ms }) => {
    const start = scrollY; const t0 = performance.now();
    await new Promise((done) => {
      const tick = (t) => {
        const k = Math.min(1, (t - t0) / ms);
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        scrollTo(0, start + dy * e);
        if (k < 1) requestAnimationFrame(tick); else done();
      };
      requestAnimationFrame(tick);
    });
  }, { dy, ms });
}

async function settle(page) {
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => undefined);
  await page.waitForFunction(() => !document.querySelector('.ui-skeleton, [aria-busy="true"]'), null, { timeout: 15000 }).catch(() => undefined);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
}

async function runStep(page, step) {
  // Rehearsal: a step that commits data (submit: true) is only pointed at, so test runs change nothing.
  if (args.rehearse && step.submit) return runStep(page, { do: 'hover', target: step.target, ms: step.ms, hold: 900 });
  const d = step.do;
  if (d === 'wait') return page.waitForTimeout(step.ms ?? 800);
  if (d === 'scroll') {
    if (step.to) { const loc = locate(page, step.to); const box = await loc.boundingBox(); if (box) await smoothScroll(page, box.y - (step.offset ?? 0.18) * H, step.ms); return; }
    return smoothScroll(page, (step.by ?? 0.6) * H, step.ms);
  }
  if (d === 'top') return smoothScroll(page, -(await page.evaluate(() => scrollY)), step.ms ?? 900);
  if (d === 'move') return moveTo(page, step.x * W, step.y * H, step.ms);
  if (d === 'goto') { await page.goto(BASE + step.route, { waitUntil: 'domcontentloaded' }); return settle(page); }
  if (d === 'press') return page.keyboard.press(step.key);
  const loc = locate(page, step.target);
  if (d === 'hover') { await pointAt(page, loc, step.ms); return page.waitForTimeout(step.hold ?? 700); }
  if (d === 'click') {
    await pointAt(page, loc, step.ms);
    await page.waitForTimeout(180);
    await loc.click({ timeout: 8000 });
    if (step.navigates) await settle(page); else await page.waitForTimeout(step.hold ?? 600);
    return;
  }
  if (d === 'fill' || d === 'type') {
    await pointAt(page, loc, step.ms);
    await loc.click({ timeout: 8000 });
    await loc.fill('');
    await loc.pressSequentially(String(step.value), { delay: step.delay ?? 45 });
    return page.waitForTimeout(step.hold ?? 300);
  }
  if (d === 'select') { await pointAt(page, loc, step.ms); await loc.selectOption(step.value); return page.waitForTimeout(step.hold ?? 500); }
  if (d === 'check') { await pointAt(page, loc, step.ms); await loc.check(); return page.waitForTimeout(step.hold ?? 400); }
  if (d === 'upload') { await loc.setInputFiles(path.resolve(ROOT, step.file)); return page.waitForTimeout(step.hold ?? 500); }
  throw new Error(`unknown step ${d}`);
}

// ---------------------------------------------------------------- screencast → ffmpeg at constant 30 fps

async function record(page, seconds, out, during) {
  const cdp = await page.context().newCDPSession(page);
  const ff = spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-frames:v', String(Math.ceil(seconds * FPS)), '-vf', `scale=${W}:${H}:flags=lanczos,format=yuv420p`,
    '-c:v', 'libvpx-vp9', '-crf', '22', '-b:v', '0', '-deadline', 'realtime', '-cpu-used', '6', '-row-mt', '1', out], { stdio: ['pipe', 'ignore', 'pipe'] });
  let err = '';
  ff.stderr.on('data', (d) => { err += d; });
  const done = new Promise((resolve, reject) => ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg ${code}: ${err}`)))));

  let latest = null;
  cdp.on('Page.screencastFrame', async (f) => {
    latest = Buffer.from(f.data, 'base64');
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => undefined);
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  // Prime one frame so the clip never starts blank.
  const first = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 92 });
  latest = latest ?? Buffer.from(first.data, 'base64');

  const total = Math.ceil(seconds * FPS);
  let written = 0;
  const t0 = performance.now();
  let stepsError = null;
  let stepsDoneAt = null;
  const steps = during().then(() => { stepsDoneAt = performance.now(); }).catch((e) => { stepsError = e; });
  while (written < total) {
    const due = Math.floor(((performance.now() - t0) / 1000) * FPS) + 1;
    while (written < Math.min(due, total)) {
      if (!ff.stdin.write(latest)) await new Promise((r) => ff.stdin.once('drain', r));
      written++;
    }
    await new Promise((r) => setTimeout(r, 1000 / FPS / 2));
  }
  ff.stdin.end();
  await cdp.send('Page.stopScreencast').catch(() => undefined);
  await done;
  const stepsTook = stepsDoneAt === null ? Infinity : (stepsDoneAt - t0) / 1000;
  // Wait briefly for steps still running when the clip ends: a stalled step must fail the scene, not pass silently.
  if (stepsDoneAt === null && !stepsError) await Promise.race([steps, new Promise((r) => setTimeout(r, 8000))]);
  if (stepsDoneAt === null && !stepsError) stepsError = new Error(`steps did not finish (clip ${seconds.toFixed(1)} s)`);
  return { stepsError, overran: stepsTook > seconds + 0.5 };
}

// ---------------------------------------------------------------- sign-in with the one-click cards

const authDir = path.join(CACHE, 'auth');
async function contextFor(browser, persona) {
  mkdirSync(authDir, { recursive: true });
  const file = persona ? path.join(authDir, `${persona}.json`) : null;
  const opts = { viewport: { width: W, height: H }, deviceScaleFactor: 1, locale: 'en-IN', timezoneId: 'Asia/Kolkata', colorScheme: 'light' };
  const fresh = Boolean(file) && existsSync(file) && Date.now() - statSync(file).mtimeMs < 6 * 3600_000;
  const ctx = await browser.newContext(fresh ? { ...opts, storageState: file } : opts);
  await ctx.addCookies([{ name: 'walkthrough', value: 'off', url: BASE }]);
  await ctx.addInitScript(INIT);
  if (persona && !fresh) {
    const page = await ctx.newPage();
    await page.goto(`${BASE}/sign-in?as=${encodeURIComponent(persona)}`, { waitUntil: 'networkidle' });
    const card = page.locator('form.signin-form button[type=submit]');
    if (!(await card.count())) throw new Error('No one-click sign-in cards on the sign-in page. Is QUICK_SIGN_IN on and the latest main deployed?');
    // ?as= fills the form with the persona's ID and the shared password; submitting is the one-click sign-in.
    await card.first().click();
    await page.waitForURL((u) => !u.pathname.startsWith('/sign-in'), { timeout: 30000 });
    await ctx.storageState({ path: file });
    await page.close();
  }
  return ctx;
}

// ---------------------------------------------------------------- main

async function captureScene(browser, m, scene) {
  const outDir = path.join(CACHE, args.rehearse ? 'footage-rehearse' : 'footage', m.video);
  mkdirSync(outDir, { recursive: true });
  const out = path.join(outDir, `${scene.id}.webm`);
  const seconds = sceneSeconds(m.video, scene);
  const hash = createHash('sha256').update(JSON.stringify({ base: BASE, route: scene.route, persona: scene.persona, steps: scene.steps, seconds: seconds.toFixed(2) })).digest('hex').slice(0, 16);
  const side = out.replace(/\.webm$/, '.json');
  if (!args.force && existsSync(out) && existsSync(side) && JSON.parse(readFileSync(side, 'utf8')).hash === hash) {
    console.log(`  = ${m.video}/${scene.id} cached`);
    return;
  }
  const ctx = await contextFor(browser, scene.persona);
  const page = await ctx.newPage();
  try {
    await page.goto(BASE + scene.route, { waitUntil: 'domcontentloaded' });
    if (new URL(page.url()).pathname.startsWith('/sign-in') && scene.persona) throw new Error(`signed out at ${scene.route}`);
    await settle(page);
    for (const s of scene.setup ?? []) await runStep(page, s); // unrecorded preparation
    await page.mouse.move(W * 0.62, H * 0.55);
    const { stepsError, overran } = await record(page, seconds, out, async () => {
      await page.waitForTimeout(scene.leadMs ?? 500);
      for (const s of scene.steps ?? []) await runStep(page, s);
    });
    if (stepsError) throw stepsError;
    if (overran) console.warn(`  ! ${m.video}/${scene.id}: steps ran past the narration (${seconds.toFixed(1)} s); the clip was cut at the scene length`);
    await page.screenshot({ path: out.replace(/\.webm$/, '.end.png') });
    writeFileSync(side, JSON.stringify({ hash, seconds, route: scene.route, finalUrl: page.url(), at: new Date().toISOString() }, null, 2));
    console.log(`  ✓ ${m.video}/${scene.id} ${seconds.toFixed(1)} s`);
  } catch (e) {
    await page.screenshot({ path: out.replace(/\.webm$/, '.error.png') }).catch(() => undefined);
    console.error(`  ✗ ${m.video}/${scene.id}: ${e.message}`);
    process.exitCode = 1;
  } finally {
    await ctx.close();
  }
}

const manifests = loadManifests();
const browser = await chromium.launch({ channel: 'msedge', headless: !args.headed, args: ['--hide-scrollbars', '--force-color-profile=srgb'] });
const queue = manifests.map((m) => async () => {
  const scenes = m.scenes.filter((s) => s.type === 'app' && (!args.scene || s.id === args.scene));
  console.log(`${m.video}: ${scenes.length} app scene(s) from ${BASE}`);
  for (const s of scenes) await captureScene(browser, m, s);
});
const limit = Number(args.concurrency ?? 2);
await Promise.all(Array.from({ length: Math.min(limit, queue.length) }, async () => { while (queue.length) await queue.shift()(); }));
await browser.close();
