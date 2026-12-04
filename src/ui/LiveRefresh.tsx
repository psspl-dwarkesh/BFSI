'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getDictionary, type Locale } from '@/i18n/shared';
import { cx } from './cx';

export interface LiveRefreshProps {
  /** Same-origin URL returning JSON { cursor: string } that changes whenever the page's data changes. */
  endpoint: string;
  /** Poll interval. Default 4000 ms. */
  intervalMs?: number;
  locale?: Locale;
  /** Hide the visual indicator (polling still runs). */
  hidden?: boolean;
  className?: string;
}

/**
 * Keeps a server-rendered page current: polls `endpoint` (no-store) and calls router.refresh() when the cursor
 * changes. Pauses while the tab is hidden and resumes (with an immediate check) when it is visible again.
 */
export function LiveRefresh({ endpoint, intervalMs = 4000, locale = 'en', hidden, className }: LiveRefreshProps) {
  const router = useRouter();
  const cursor = useRef<string | null>(null);
  const [state, setState] = useState<'live' | 'paused' | 'error'>('live');
  const [pulse, setPulse] = useState(0);
  const dict = getDictionary(locale).shell;

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;
    let controller: AbortController | null = null;

    async function check() {
      controller?.abort();
      controller = new AbortController();
      try {
        const res = await fetch(endpoint, { cache: 'no-store', signal: controller.signal, headers: { accept: 'application/json' } });
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { cursor?: unknown };
        const next = typeof body.cursor === 'string' || typeof body.cursor === 'number' ? String(body.cursor) : null;
        if (next !== null) {
          if (cursor.current !== null && next !== cursor.current) {
            router.refresh();
            setPulse((p) => p + 1);
          }
          cursor.current = next;
        }
        if (!stopped) setState('live');
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError' && !stopped) setState('error');
      }
    }

    function schedule() {
      if (timer) clearTimeout(timer);
      if (stopped || document.visibilityState === 'hidden') return;
      timer = setTimeout(async () => {
        await check();
        schedule();
      }, intervalMs);
    }

    function onVisibility() {
      if (document.visibilityState === 'hidden') {
        if (timer) clearTimeout(timer);
        timer = null;
        setState('paused');
      } else {
        void check().then(schedule);
      }
    }

    void check().then(schedule);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      controller?.abort();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [endpoint, intervalMs, router]);

  if (hidden) return null;
  return (
    <span className={cx('ui-live', `ui-live--${state}`, className)} title={state === 'live' ? `${dict.live} · ${Math.round(intervalMs / 1000)}s` : undefined}>
      <span className="ui-live__dot" key={pulse} aria-hidden="true" />
      <span>{state === 'paused' ? dict.livePaused : dict.live}</span>
    </span>
  );
}
