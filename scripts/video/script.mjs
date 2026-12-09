// Writes docs/VIDEO-SCRIPT.md from the scene manifests: the readable transcript, scene by scene, with the tab
// summaries the player shows. Run after editing any scenes/*.json:  node script.mjs
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const ORDER = ['overview', 'customer', 'partner', 'ops', 'admin'];
const PERSONA = {
  'cust-midclaim': 'Priya Patel (policyholder)', 'partner-hospital': 'Anita Rao (hospital insurance desk)',
  'ops-processor': 'Sanjay Gupta (claims processor)', 'ops-manager': 'Arjun Reddy (claims manager)',
  'admin-rules': 'Rules configurator', 'admin-audit': 'Compliance auditor',
};

const files = readdirSync(path.join(HERE, 'scenes')).filter((f) => f.endsWith('.json') && !f.startsWith('_'));
const manifests = files.map((f) => JSON.parse(readFileSync(path.join(HERE, 'scenes', f), 'utf8')))
  .sort((a, b) => ORDER.indexOf(a.video) - ORDER.indexOf(b.video));

const words = (s) => (s ?? '').split(/\s+/).filter(Boolean).length;
const out = [
  '# Walkthrough videos: transcript',
  '',
  'Generated from `scripts/video/scenes/*.json` by `node scripts/video/script.mjs`. Edit the manifests, not this file.',
  'Each portal shows its own video in the floating player; the admin console can switch between all five.',
  '',
];

for (const m of manifests) {
  const json = path.join(ROOT, 'public', 'video', `${m.video}.json`);
  const built = existsSync(json) ? JSON.parse(readFileSync(json, 'utf8')) : null;
  const total = m.scenes.reduce((n, s) => n + words(s.narration), 0);
  const people = [...new Set(m.scenes.map((s) => s.persona).filter(Boolean))].map((p) => PERSONA[p] ?? p);
  out.push(`## ${m.title} (\`${m.video}\`)`, '');
  out.push(`- Shown in: ${m.portal === 'admin' && m.video !== 'admin' ? 'admin console' : `${m.portal} portal`}${m.video !== 'overview' && m.portal !== 'admin' ? ' and the admin console' : ''}`);
  if (people.length) out.push(`- Signed in as: ${people.join(', ')}`);
  out.push(`- Narration: ${total} words${built ? `, final length ${Math.floor(built.duration / 60)} min ${Math.round(built.duration % 60)} s` : ''}`, '');
  const tabs = m.scenes.filter((s) => s.tab);
  if (tabs.length) {
    out.push('**Tabs, top to bottom (player summary)**', '', '| Tab | Summary |', '| --- | --- |');
    for (const s of tabs) out.push(`| ${s.tab.label} | ${s.tab.summary} |`);
    out.push('');
  }
  out.push('**Scenes**', '');
  for (const s of m.scenes) {
    const kind = s.type === 'slide' ? `slide · ${s.slide?.kind}` : `app · \`${s.route}\``;
    const heading = s.type === 'slide' ? ` · “${s.slide?.heading ?? ''}”` : '';
    out.push(`**${s.id}** (${kind}${heading})${s.chapter ? ` · chapter: ${s.chapter}` : ''}  `);
    out.push(s.narration ? s.narration : '_(no narration)_', '');
  }
}

writeFileSync(path.join(ROOT, 'docs', 'VIDEO-SCRIPT.md'), out.join('\n'));
console.log(`docs/VIDEO-SCRIPT.md: ${manifests.length} videos, ${manifests.reduce((n, m) => n + m.scenes.length, 0)} scenes`);
