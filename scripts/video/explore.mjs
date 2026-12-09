// UI survey for writing the transcript: signs in as each one-click persona, opens every sidebar tab (plus the first
// detail page linked from list pages) and saves a full-page screenshot and a text outline of what is on screen.
//   node explore.mjs [--persona cust-midclaim] [--base https://…]
// Output: .video-cache/explore/<persona>/<nn>-<slug>.{png,txt}. Read-only: it never clicks buttons or submits forms.

import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(HERE, '..', '..', '.video-cache', 'explore');
const argv = process.argv.slice(2);
const arg = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
const BASE = (arg('base') ?? 'https://abhaya-insurance-prakash-infotech.vercel.app').replace(/\/$/, '');
const PERSONAS = arg('persona') ? [arg('persona')] : ['cust-midclaim', 'partner-hospital', 'ops-processor', 'ops-manager', 'admin-rules', 'admin-audit'];
const DETAIL = [/^\/c\/policies\/[^/]+$/, /^\/c\/claims\/CLM-[^/]+$/, /^\/c\/renew\/[^/]+$/, /^\/ops\/claims\/CLM-[^/]+$/];

async function outline(page) {
  return page.evaluate(() => {
    const main = document.querySelector('main') ?? document.body;
    const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const name = (el) => (el.getAttribute('aria-label') || el.innerText || el.value || '').replace(/\s+/g, ' ').trim().slice(0, 90);
    const list = (sel) => [...main.querySelectorAll(sel)].filter(vis).map(name).filter(Boolean);
    const fields = [...main.querySelectorAll('input:not([type=hidden]), select, textarea')].filter(vis).map((el) => {
      const id = el.id && document.querySelector(`label[for="${el.id}"]`);
      const label = (id?.innerText || el.closest('label')?.innerText || el.getAttribute('aria-label') || el.placeholder || el.name || '').replace(/\s+/g, ' ').trim();
      return `${el.tagName.toLowerCase()}${el.type ? `[${el.type}]` : ''} "${label.slice(0, 60)}" name=${el.name}`;
    });
    const tabs = [...main.querySelectorAll('[role=tab]')].map(name);
    const details = [...main.querySelectorAll('details > summary')].filter(vis).map(name);
    return [
      `URL: ${location.pathname}${location.search}`,
      `TITLE: ${document.title}`,
      `HEADINGS: ${list('h1,h2,h3').join(' | ')}`,
      `BUTTONS: ${list('button').join(' | ')}`,
      `LINKS: ${[...new Set(list('a'))].slice(0, 60).join(' | ')}`,
      `HREFS: ${[...new Set([...main.querySelectorAll('a[href^="/"]')].map((a) => a.getAttribute('href')))].slice(0, 80).join(' ')}`,
      `FIELDS: ${fields.join(' | ')}`,
      `TABS: ${tabs.join(' | ')}`,
      `DISCLOSURES: ${details.join(' | ')}`,
      `HEIGHT: ${Math.round(document.documentElement.scrollHeight / innerHeight * 100) / 100} screens`,
      '--- TEXT ---',
      main.innerText.replace(/\n{3,}/g, '\n\n').slice(0, 5000),
    ].join('\n');
  });
}

async function settle(page) {
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => undefined);
  await page.waitForTimeout(600);
}

async function survey(browser, persona) {
  const dir = path.join(OUT, persona);
  mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-IN', timezoneId: 'Asia/Kolkata' });
  await ctx.addCookies([{ name: 'walkthrough', value: 'off', url: BASE }]);
  const page = await ctx.newPage();
  await page.goto(`${BASE}/sign-in?as=${persona}`, { waitUntil: 'networkidle' });
  await page.locator('form.signin-form button[type=submit]').click();
  await page.waitForURL((u) => !u.pathname.startsWith('/sign-in'), { timeout: 30000 });
  await settle(page);
  const links = await page.$$eval('nav[aria-label="Main navigation"] a', (as) => as.map((a) => ({ href: a.getAttribute('href'), label: a.innerText.trim() })));
  const queue = [...links];
  const seen = new Set();
  let n = 0;
  while (queue.length) {
    const { href, label } = queue.shift();
    if (!href || seen.has(href)) continue;
    seen.add(href);
    await page.goto(BASE + href, { waitUntil: 'domcontentloaded' });
    await settle(page);
    const slug = `${String(++n).padStart(2, '0')}-${href.replace(/^\//, '').replace(/[^\w-]+/g, '_') || 'home'}`;
    const text = `NAV: ${label}\n${await outline(page)}`;
    writeFileSync(path.join(dir, `${slug}.txt`), text);
    await page.screenshot({ path: path.join(dir, `${slug}.png`), fullPage: true });
    // One detail page per pattern, linked from this page.
    const hrefs = await page.$$eval('main a[href^="/"]', (as) => as.map((a) => a.getAttribute('href')));
    for (const re of DETAIL) {
      const hit = hrefs.find((h) => re.test(h) && !seen.has(h));
      if (hit && ![...seen].some((s) => re.test(s))) queue.unshift({ href: hit, label: `(detail from ${label})` });
    }
    // Claim sub-pages for the first customer claim.
    const claim = /^\/c\/claims\/(CLM-[^/]+)$/.exec(href);
    if (claim) for (const sub of ['documents', 'bill', 'coverage', 'settlement']) queue.unshift({ href: `${href}/${sub}`, label: `(claim ${sub})` });
  }
  console.log(`${persona}: ${n} pages`);
  await ctx.close();
}

const browser = await chromium.launch({ channel: 'msedge' });
await Promise.all(PERSONAS.map((p) => survey(browser, p).catch((e) => console.error(`${p}: ${e.message}`))));
await browser.close();
