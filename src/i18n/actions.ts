'use server';

import { cookies } from 'next/headers';
import { LOCALE_COOKIE, isLocale } from './shared';

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

/**
 * Sets the `lang` cookie from a form field named `lang` ('en' | 'hi').
 * Setting a cookie in a Server Action re-renders the current route, so the new language shows immediately.
 */
export async function setLocaleAction(formData: FormData): Promise<void> {
  const value = formData.get('lang');
  const locale = isLocale(value) ? value : 'en';
  const store = await cookies();
  store.set(LOCALE_COOKIE, locale, { path: '/', maxAge: ONE_YEAR_SECONDS, sameSite: 'lax' });
}
