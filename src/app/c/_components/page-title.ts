// Browser tab titles for customer pages, in the reader's language (WCAG 2.2 success criterion 2.4.2, page titled).
// The root layout adds "· Abhaya Insurance". `ref` is the claim, policy or renewal number the page is about.

import type { Metadata } from 'next';
import { getLocale } from '@/i18n';

export async function localTitle(en: string, hi: string, ref?: string): Promise<Metadata> {
  const text = (await getLocale()) === 'hi' ? hi : en;
  return { title: ref ? `${text} · ${ref}` : text };
}
