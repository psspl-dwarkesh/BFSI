// Unit tests for the floating walkthrough player's pure helpers: portal → videos, manifest parsing, "on this page"
// tab matching, time formatting, stored state and the recording cookie.
// Run: node --test tests/walkthrough.test.ts

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  PORTAL_VIDEOS, VIDEO_LABELS, formatRunningTime, formatTimestamp, hrefCoversPath, manifestUrl, matchTab, parseManifest,
  parseStoredState, storageKey, videosForPortal, walkthroughDisabled,
} from '../src/ui/walkthrough/walkthrough-helpers.ts';

const customerTabs = [
  { label: 'Dashboard', href: '/c', summary: 'Your policies at a glance.', start: 12.3 },
  { label: 'Claims', href: '/c/claims', summary: 'Track every claim.', start: 60 },
  { label: 'New claim', href: '/c/claims/new', summary: 'Start a claim.', start: 95.5 },
  { label: 'Renew', href: '/c/renew', summary: 'Renew in one step.', start: 222 },
];

describe('portal videos', () => {
  it('gives each portal its own video and admin all five, overview first', () => {
    assert.deepEqual(videosForPortal('customer'), ['customer']);
    assert.deepEqual(videosForPortal('partner'), ['partner']);
    assert.deepEqual(videosForPortal('ops'), ['ops']);
    assert.deepEqual(videosForPortal('admin'), ['overview', 'customer', 'partner', 'ops', 'admin']);
  });

  it('labels the admin chips in order', () => {
    assert.deepEqual(PORTAL_VIDEOS.admin.map((v) => VIDEO_LABELS[v].en), ['Overview', 'Customers', 'Partners', 'Operations', 'Admin']);
    for (const v of PORTAL_VIDEOS.admin) assert.ok(VIDEO_LABELS[v].hi.length > 0);
  });

  it('reads manifests from /video/<video>.json', () => {
    assert.equal(manifestUrl('overview'), '/video/overview.json');
  });
});

describe('parseManifest', () => {
  const good = {
    video: 'customer', portal: 'customer', title: 'Customer portal overview', src: '/video/customer.mp4',
    poster: '/video/customer.jpg', captions: '/video/customer.vtt', duration: 331.4,
    chapters: [{ title: 'Dashboard', start: 12.3 }], tabs: customerTabs,
  };

  it('accepts the documented format', () => {
    const m = parseManifest(good, 'customer');
    assert.ok(m);
    assert.equal(m.title, 'Customer portal overview');
    assert.equal(m.duration, 331.4);
    assert.equal(m.tabs.length, 4);
    assert.deepEqual(m.chapters, [{ title: 'Dashboard', start: 12.3 }]);
  });

  it('rejects files that cannot play or belong to another video', () => {
    assert.equal(parseManifest(null, 'customer'), null);
    assert.equal(parseManifest([], 'customer'), null);
    assert.equal(parseManifest({ ...good, src: '' }, 'customer'), null);
    assert.equal(parseManifest({ ...good, title: '  ' }, 'customer'), null);
    assert.equal(parseManifest(good, 'partner'), null);
  });

  it('never loads or links to another origin', () => {
    assert.equal(parseManifest({ ...good, src: 'https://elsewhere.example/v.mp4' }, 'customer'), null);
    assert.equal(parseManifest({ ...good, src: '//elsewhere.example/v.mp4' }, 'customer'), null);
    const m = parseManifest({ ...good, poster: 'javascript:alert(1)', tabs: [{ label: 'X', href: 'https://x.example', summary: '', start: 1 }] }, 'customer');
    assert.ok(m);
    assert.equal(m.poster, null);
    assert.deepEqual(m.tabs, []);
  });

  it('drops malformed rows but keeps the rest', () => {
    const m = parseManifest({
      ...good,
      duration: 'long',
      tabs: [...customerTabs, { label: 'Broken', href: '/c/x', start: -1 }, { label: '', href: '/c/y', start: 3 }, 'nope', { label: 'No summary', href: '/c/help', start: 300 }],
    }, 'customer');
    assert.ok(m);
    assert.equal(m.duration, 0);
    assert.deepEqual(m.tabs.map((t) => t.label), ['Dashboard', 'Claims', 'New claim', 'Renew', 'No summary']);
    assert.equal(m.tabs[4].summary, '');
  });
});

describe('matchTab', () => {
  it('matches a portal home only on itself', () => {
    assert.equal(matchTab(customerTabs, '/c')?.label, 'Dashboard');
    assert.equal(matchTab(customerTabs, '/c/')?.label, 'Dashboard');
    assert.equal(matchTab(customerTabs, '/c/profile'), null);
    assert.equal(hrefCoversPath('/c', '/c/claims'), false);
  });

  it('prefers the longest matching href', () => {
    assert.equal(matchTab(customerTabs, '/c/claims')?.label, 'Claims');
    assert.equal(matchTab(customerTabs, '/c/claims/CLM-1042')?.label, 'Claims');
    assert.equal(matchTab(customerTabs, '/c/claims/new')?.label, 'New claim');
    assert.equal(matchTab(customerTabs, '/c/renew?policy=1#top')?.label, 'Renew');
  });

  it('matches whole segments only', () => {
    assert.equal(matchTab(customerTabs, '/c/claimsx'), null);
    assert.equal(matchTab(customerTabs, '/c/renewal'), null);
  });

  it('handles no path and no tabs', () => {
    assert.equal(matchTab(customerTabs, null), null);
    assert.equal(matchTab([], '/c'), null);
  });
});

describe('time formatting', () => {
  it('writes the running time in minutes and seconds', () => {
    assert.equal(formatRunningTime(330), '5 min 30 s');
    assert.equal(formatRunningTime(331.4), '5 min 31 s');
    assert.equal(formatRunningTime(300), '5 min');
    assert.equal(formatRunningTime(45), '45 s');
    assert.equal(formatRunningTime(Number.NaN), '0 s');
    assert.equal(formatRunningTime(330, 'hi'), '5 मिनट 30 सेकंड');
  });

  it('writes chapter timestamps as m:ss', () => {
    assert.equal(formatTimestamp(222), '3:42');
    assert.equal(formatTimestamp(5.9), '0:05');
    assert.equal(formatTimestamp(0), '0:00');
    assert.equal(formatTimestamp(-3), '0:00');
    assert.equal(formatTimestamp(3723), '1:02:03');
  });
});

describe('stored state', () => {
  it('keys the state per portal', () => {
    assert.equal(storageKey('customer'), 'walkthrough:customer');
    assert.equal(storageKey('admin'), 'walkthrough:admin');
  });

  it('starts as the pill on a first visit and restores a remembered choice', () => {
    assert.equal(parseStoredState(null), 'minimised');
    assert.equal(parseStoredState(undefined), 'minimised');
    assert.equal(parseStoredState('garbage'), 'minimised');
    assert.equal(parseStoredState('open'), 'open');
    assert.equal(parseStoredState('minimised'), 'minimised');
    assert.equal(parseStoredState('closed'), 'closed');
  });
});

describe('walkthroughDisabled', () => {
  it('hides the player when recordings set walkthrough=off', () => {
    assert.equal(walkthroughDisabled('walkthrough=off'), true);
    assert.equal(walkthroughDisabled('theme=dark; walkthrough=off; locale=en'), true);
    assert.equal(walkthroughDisabled('theme=dark;walkthrough= OFF'), true);
  });

  it('shows it otherwise', () => {
    assert.equal(walkthroughDisabled(''), false);
    assert.equal(walkthroughDisabled(null), false);
    assert.equal(walkthroughDisabled('walkthrough=on'), false);
    assert.equal(walkthroughDisabled('my_walkthrough=off'), false);
  });
});
