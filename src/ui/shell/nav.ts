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

/** The longest href that equals the pathname or is a parent segment of it (so /c does not light up on /c/claims). */
export function activeHref(pathname: string, hrefs: string[]): string | null {
  let best: string | null = null;
  for (const raw of hrefs) {
    const href = raw.split(/[?#]/)[0].replace(/\/$/, '') || '/';
    const match = pathname === href || (href !== '/' && pathname.startsWith(`${href}/`));
    if (match && (best === null || href.length > best.split(/[?#]/)[0].length)) best = raw;
  }
  return best;
}
