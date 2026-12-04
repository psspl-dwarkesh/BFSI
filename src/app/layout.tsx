import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/inter';
import '@fontsource/noto-sans-devanagari/400.css';
import '@fontsource/noto-sans-devanagari/500.css';
import '@fontsource/noto-sans-devanagari/600.css';
import '@fontsource/noto-sans-devanagari/700.css';
import './globals.css';
import { getLocale, getTheme } from '@/i18n';

export const metadata: Metadata = {
  title: {
    template: '%s · Abhaya Insurance (demo)',
    default: 'Abhaya Insurance (demo)',
  },
  description:
    'Abhaya Insurance is a fictional insurer for demonstration: health and motor claims and renewals with visible promise clocks, named people and itemised money. Synthetic data only.',
  applicationName: 'Abhaya Insurance (demo)',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F7F8FA' },
    { media: '(prefers-color-scheme: dark)', color: '#14161A' },
  ],
};

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const [locale, theme] = await Promise.all([getLocale(), getTheme()]);
  return (
    <html lang={locale} data-theme={theme} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
