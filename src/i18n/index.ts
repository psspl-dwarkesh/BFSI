// Server entry for i18n. Adds getLocale()/getT() (reads the `lang` cookie through next/headers) on top of the
// client-safe helpers in ./shared. Do not import this file from 'use client' components: use '@/i18n/shared'.

import { cookies } from 'next/headers';
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  THEME_COOKIE,
  createT,
  getDictionary,
  isLocale,
  type Locale,
  type SharedDictionary,
  type Translator,
} from './shared';

export * from './shared';

/** The visitor's language from the `lang` cookie; 'en' when unset or invalid. */
export async function getLocale(): Promise<Locale> {
  const store = await cookies();
  const value = store.get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

/** Shared-dictionary translator for the current request: `const t = await getT(); t('shell.home')`. */
export async function getT(): Promise<Translator<SharedDictionary> & { locale: Locale }> {
  const locale = await getLocale();
  const t = createT(getDictionary(locale)) as Translator<SharedDictionary> & { locale: Locale };
  t.locale = locale;
  return t;
}

export type Theme = 'light' | 'dark';

/** The visitor's theme from the `theme` cookie; 'light' when unset. */
export async function getTheme(): Promise<Theme> {
  const store = await cookies();
  return store.get(THEME_COOKIE)?.value === 'dark' ? 'dark' : 'light';
}
