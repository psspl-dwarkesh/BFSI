'use client';

import { useSyncExternalStore } from 'react';
import { getDictionary, THEME_COOKIE, type Locale } from '@/i18n/shared';
import { Icon } from './Icon';
import { cx } from './cx';

type Theme = 'light' | 'dark';

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}

function readTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

export interface ThemeToggleProps {
  /** The theme the server rendered (from the `theme` cookie) so hydration matches. Default 'light'. */
  initial?: Theme;
  locale?: Locale;
  /** Show the text label next to the icon. */
  showLabel?: boolean;
  className?: string;
}

/** Light/dark switch: sets data-theme on <html> and the `theme` cookie (read by the root layout). */
export function ThemeToggle({ initial = 'light', locale = 'en', showLabel = false, className }: ThemeToggleProps) {
  const theme = useSyncExternalStore(subscribe, readTheme, () => initial);
  const dict = getDictionary(locale).shell;
  const dark = theme === 'dark';

  function toggle() {
    const next: Theme = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <button
      type="button"
      className={cx('ui-btn', 'ui-btn--ghost', 'ui-btn--sm', !showLabel && 'ui-btn--icon', 'ui-theme-toggle', className)}
      aria-pressed={dark}
      aria-label={showLabel ? undefined : dict.darkTheme}
      title={dark ? dict.switchToLight : dict.switchToDark}
      onClick={toggle}
    >
      <Icon name={dark ? 'moon' : 'sun'} size={18} />
      {showLabel ? <span className="ui-btn__label">{dict.darkTheme}</span> : null}
    </button>
  );
}
