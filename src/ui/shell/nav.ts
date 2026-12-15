import type { IconName } from '../Icon';

export interface ShellNavLink {
  href: string;
  label: string;
  icon: IconName;
  /** Count or short text shown after the label ("3", "New"). */
  badge?: number | string;
}

export interface ShellNavSection {
  label: string;
  links: ShellNavLink[];
}

/**
 * The longest href that equals the pathname or is a parent segment of it (so /c does not light up on /c/claims).
 * A portal's home (/c, /p, /ops, /admin) matches only itself: a page the menu does not list lights up nothing,
 * rather than "Dashboard".
 */
export function activeHref(pathname: string, hrefs: string[]): string | null {
  let best: string | null = null;
  for (const raw of hrefs) {
    const href = raw.split(/[?#]/)[0].replace(/\/$/, '') || '/';
    const home = href.split('/').filter(Boolean).length <= 1;
    const match = pathname === href || (!home && pathname.startsWith(`${href}/`));
    if (match && (best === null || href.length > best.split(/[?#]/)[0].length)) best = raw;
  }
  return best;
}
