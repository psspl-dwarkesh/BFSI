// Pure helpers for the floating walkthrough player: which videos each portal offers, how a manifest is read,
// which tab the current page belongs to, how times are written and how the open/minimised/closed choice is stored.
// No React and no '@/' imports, so node:test can load this file directly (tests/walkthrough.test.ts).

export type WalkthroughPortal = 'customer' | 'partner' | 'ops' | 'admin';
export type WalkthroughVideoId = 'overview' | 'customer' | 'partner' | 'ops' | 'admin';
export type WalkthroughLocale = 'en' | 'hi';

/** Videos offered in each portal, in chip order. Admin can switch between all five. */
export const PORTAL_VIDEOS: Readonly<Record<WalkthroughPortal, readonly WalkthroughVideoId[]>> = {
  customer: ['customer'],
  partner: ['partner'],
  ops: ['ops'],
  admin: ['overview', 'customer', 'partner', 'ops', 'admin'],
};

/** Chip labels for the admin video switcher. */
export const VIDEO_LABELS: Readonly<Record<WalkthroughVideoId, Record<WalkthroughLocale, string>>> = {
  overview: { en: 'Overview', hi: 'अवलोकन' },
  customer: { en: 'Customers', hi: 'ग्राहक' },
  partner: { en: 'Partners', hi: 'पार्टनर' },
  ops: { en: 'Operations', hi: 'ऑपरेशंस' },
  admin: { en: 'Admin', hi: 'एडमिन' },
};

export function videosForPortal(portal: WalkthroughPortal): readonly WalkthroughVideoId[] {
  return PORTAL_VIDEOS[portal] ?? [];
}

export function manifestUrl(video: WalkthroughVideoId): string {
  return `/video/${video}.json`;
}

// ---------------------------------------------------------------------------------------------------------------
// Manifest (public/video/<video>.json, see scripts/video/MANIFEST.md)
// ---------------------------------------------------------------------------------------------------------------

export interface WalkthroughChapter {
  title: string;
  start: number;
}

export interface WalkthroughTab {
  label: string;
  href: string;
  summary: string;
  start: number;
}

export interface WalkthroughManifest {
  video: WalkthroughVideoId;
  portal: string;
  title: string;
  src: string;
  poster: string | null;
  captions: string | null;
  duration: number;
  chapters: WalkthroughChapter[];
  tabs: WalkthroughTab[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function seconds(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

/** Same-site paths only: the player never loads or links to another origin. */
function sitePath(value: unknown): string | null {
  const text = nonEmptyString(value);
  return text && text.startsWith('/') && !text.startsWith('//') ? text : null;
}

/**
 * Validates a manifest as fetched. Returns null when it is unusable (no title, no video file, wrong video id);
 * malformed chapter or tab rows are dropped rather than failing the whole file.
 */
export function parseManifest(raw: unknown, expected: WalkthroughVideoId): WalkthroughManifest | null {
  if (!isRecord(raw)) return null;
  if (raw.video !== undefined && raw.video !== expected) return null;
  const title = nonEmptyString(raw.title);
  const src = sitePath(raw.src);
  if (!title || !src) return null;

  const chapters: WalkthroughChapter[] = [];
  if (Array.isArray(raw.chapters)) {
    for (const row of raw.chapters) {
      if (!isRecord(row)) continue;
      const chapterTitle = nonEmptyString(row.title);
      const start = seconds(row.start);
      if (chapterTitle && start !== null) chapters.push({ title: chapterTitle, start });
    }
  }

  const tabs: WalkthroughTab[] = [];
  if (Array.isArray(raw.tabs)) {
    for (const row of raw.tabs) {
      if (!isRecord(row)) continue;
      const label = nonEmptyString(row.label);
      const href = sitePath(row.href);
      const start = seconds(row.start);
      if (!label || !href || start === null) continue;
      tabs.push({ label, href, start, summary: typeof row.summary === 'string' ? row.summary : '' });
    }
  }

  return {
    video: expected,
    portal: typeof raw.portal === 'string' ? raw.portal : '',
    title,
    src,
    poster: sitePath(raw.poster),
    captions: sitePath(raw.captions),
    duration: seconds(raw.duration) ?? 0,
    chapters,
    tabs,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// "On this page": which tab does the current path belong to?
// ---------------------------------------------------------------------------------------------------------------

function normalisePath(path: string): string {
  const bare = path.split(/[?#]/)[0] || '/';
  return bare.length > 1 ? bare.replace(/\/+$/, '') || '/' : bare;
}

/**
 * Whether a tab href covers the current path. A portal home (a single segment such as /c, /p, /ops or /admin)
 * only covers itself; any deeper href also covers its sub-pages (/c/claims covers /c/claims/CLM-1, not /c/claimsx).
 */
export function hrefCoversPath(href: string, path: string): boolean {
  const h = normalisePath(href);
  const p = normalisePath(path);
  if (h === p) return true;
  const segments = h.split('/').filter(Boolean).length;
  if (segments <= 1) return false;
  return p.startsWith(`${h}/`);
}

/** The tab whose href is the longest match for the path, or null. Ties keep the first tab in order. */
export function matchTab<T extends { href: string }>(tabs: readonly T[], path: string | null | undefined): T | null {
  if (!path) return null;
  let best: T | null = null;
  let bestLength = -1;
  for (const tab of tabs) {
    if (!hrefCoversPath(tab.href, path)) continue;
    const length = normalisePath(tab.href).length;
    if (length > bestLength) {
      best = tab;
      bestLength = length;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------------------------------------------
// Time formatting
// ---------------------------------------------------------------------------------------------------------------

/** Running time for the header: "5 min 30 s", "5 min", "45 s" (Hindi: "5 मिनट 30 सेकंड"). */
export function formatRunningTime(totalSeconds: number, locale: WalkthroughLocale = 'en'): string {
  const whole = Number.isFinite(totalSeconds) && totalSeconds > 0 ? Math.round(totalSeconds) : 0;
  const minutes = Math.floor(whole / 60);
  const secs = whole % 60;
  const min = locale === 'hi' ? 'मिनट' : 'min';
  const sec = locale === 'hi' ? 'सेकंड' : 's';
  if (minutes === 0) return `${secs} ${sec}`;
  if (secs === 0) return `${minutes} ${min}`;
  return `${minutes} ${min} ${secs} ${sec}`;
}

/** Chapter timestamp: "3:42", "0:05", or "1:02:03" past an hour. Fractions are dropped, never rounded up. */
export function formatTimestamp(totalSeconds: number): string {
  const whole = Number.isFinite(totalSeconds) && totalSeconds > 0 ? Math.floor(totalSeconds) : 0;
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const secs = String(whole % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${secs}` : `${minutes}:${secs}`;
}

// ---------------------------------------------------------------------------------------------------------------
// Visibility state, remembered per portal
// ---------------------------------------------------------------------------------------------------------------

/**
 * - open: the card is shown, once someone opens it from the pill.
 * - minimised: the card collapses to the "Watch overview" pill; a playing video keeps playing. The default on a
 *   portal's first visit, so the card never covers the page until someone asks for it.
 * - closed: the card collapses to the same pill and the video is paused.
 * Minimised and closed both come back as the pill on the next visit; only a remembered "open" opens the card.
 */
export type WalkthroughState = 'open' | 'minimised' | 'closed';

export const WALKTHROUGH_STATES: readonly WalkthroughState[] = ['open', 'minimised', 'closed'];

export function storageKey(portal: WalkthroughPortal): string {
  return `walkthrough:${portal}`;
}

/** Reads a stored value; anything unknown (or nothing stored) means a first visit, which shows the pill. */
export function parseStoredState(raw: string | null | undefined): WalkthroughState {
  return WALKTHROUGH_STATES.includes(raw as WalkthroughState) ? (raw as WalkthroughState) : 'minimised';
}

/** Recordings set `walkthrough=off` so the player stays out of the footage. */
export function walkthroughDisabled(cookieHeader: string | null | undefined): boolean {
  if (!cookieHeader) return false;
  return cookieHeader.split(';').some((part) => {
    const [name, ...rest] = part.split('=');
    return name.trim() === 'walkthrough' && rest.join('=').trim().toLowerCase() === 'off';
  });
}
