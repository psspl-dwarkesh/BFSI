'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '../Icon';
import { cx } from '../cx';
import {
  VIDEO_LABELS,
  formatRunningTime,
  formatTimestamp,
  manifestUrl,
  matchTab,
  parseManifest,
  parseStoredState,
  storageKey,
  videosForPortal,
  walkthroughDisabled,
  type WalkthroughLocale,
  type WalkthroughManifest,
  type WalkthroughPortal,
  type WalkthroughState,
} from './walkthrough-helpers';
import './walkthrough.css';

const COPY = {
  en: {
    minimise: 'Minimise walkthrough',
    close: 'Close walkthrough',
    reopen: 'Watch overview',
    views: 'Walkthrough views',
    video: 'Video',
    tabs: 'Tabs',
    choose: 'Choose a walkthrough',
    onThisPage: 'On this page',
    jump: 'Jump to',
    watch: 'Watch',
    open: 'Open',
    watchFrom: (label: string, at: string) => `Watch ${label} from ${at}`,
    openPage: (label: string) => `Open ${label}`,
    captions: 'English',
    noTabs: 'This walkthrough has no tab chapters yet.',
    unsupported: 'Your browser cannot play this video.',
  },
  hi: {
    minimise: 'वॉकथ्रू छोटा करें',
    close: 'वॉकथ्रू बंद करें',
    reopen: 'अवलोकन देखें',
    views: 'वॉकथ्रू दृश्य',
    video: 'वीडियो',
    tabs: 'टैब',
    choose: 'वॉकथ्रू चुनें',
    onThisPage: 'इस पेज पर',
    jump: 'यहाँ जाएँ:',
    watch: 'देखें',
    open: 'खोलें',
    watchFrom: (label: string, at: string) => `${label} ${at} से देखें`,
    openPage: (label: string) => `${label} खोलें`,
    captions: 'English',
    noTabs: 'इस वॉकथ्रू में अभी टैब अध्याय नहीं हैं।',
    unsupported: 'आपका ब्राउज़र यह वीडियो नहीं चला सकता।',
  },
} as const;

type View = 'video' | 'tabs';
const VIEWS: readonly View[] = ['video', 'tabs'];

export interface WalkthroughPlayerProps {
  portal: WalkthroughPortal;
  locale?: WalkthroughLocale;
}

/**
 * Floating walkthrough video for a portal, mounted once by the portal frame so playback carries on between pages.
 * Reads /video/<video>.json at runtime; videos whose file is missing or unusable are skipped, and with none left
 * (or with the `walkthrough=off` cookie that recordings set) nothing renders at all. It never autoplays.
 *
 * States, remembered per portal in localStorage (`walkthrough:<portal>`): open (shown after someone opens it),
 * minimised (collapses to the pill, playback continues; the default on the first visit) and closed (collapses to the pill, playback pauses).
 */
export function WalkthroughPlayer({ portal, locale = 'en' }: WalkthroughPlayerProps) {
  const t = COPY[locale] ?? COPY.en;
  const pathname = usePathname();
  const [manifests, setManifests] = useState<WalkthroughManifest[] | null>(null);
  const [state, setState] = useState<WalkthroughState>('minimised');
  const [active, setActive] = useState(0);
  const [view, setView] = useState<View>('video');
  const videoRef = useRef<HTMLVideoElement>(null);
  const pillRef = useRef<HTMLButtonElement>(null);
  const minimiseRef = useRef<HTMLButtonElement>(null);
  const tabRefs = useRef<Record<View, HTMLButtonElement | null>>({ video: null, tabs: null });
  const pendingFocus = useRef<'pill' | 'card' | 'video' | null>(null);
  const uid = useId();

  // Load once per portal: the cookie and the stored state are read in the browser only, after mount.
  useEffect(() => {
    if (walkthroughDisabled(document.cookie)) return;
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(storageKey(portal));
    } catch {
      stored = null;
    }
    const controller = new AbortController();
    Promise.all(
      videosForPortal(portal).map((video) =>
        fetch(manifestUrl(video), { signal: controller.signal })
          .then((res) => (res.ok ? res.json() : null))
          .then((json: unknown) => (json === null ? null : parseManifest(json, video)))
          .catch(() => null),
      ),
    ).then((loaded) => {
      if (controller.signal.aborted) return;
      const usable = loaded.filter((m): m is WalkthroughManifest => m !== null);
      if (usable.length === 0) return;
      setManifests(usable);
      setState(parseStoredState(stored));
    });
    return () => controller.abort();
  }, [portal]);

  // Move focus only after a viewer action (never on load), once the target is visible.
  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    pendingFocus.current = null;
    if (target === 'pill') pillRef.current?.focus();
    else if (target === 'video') videoRef.current?.focus();
    else minimiseRef.current?.focus();
  }, [state, view]);

  if (!manifests || manifests.length === 0) return null;

  const manifest = manifests[Math.min(active, manifests.length - 1)];
  const open = state === 'open';
  const current = matchTab(manifest.tabs, pathname);
  const runningTime = manifest.duration > 0 ? formatRunningTime(manifest.duration, locale) : null;
  const titleId = `${uid}-title`;
  const panelId = (v: View) => `${uid}-panel-${v}`;
  const tabId = (v: View) => `${uid}-tab-${v}`;

  function change(next: WalkthroughState, focus: 'pill' | 'card') {
    if (next === 'closed') videoRef.current?.pause();
    pendingFocus.current = focus;
    setState(next);
    try {
      window.localStorage.setItem(storageKey(portal), next);
    } catch {
      // Storage can be unavailable (private mode, quota); the choice then lasts for this page view only.
    }
  }

  function seekTo(start: number) {
    setView('video');
    const video = videoRef.current;
    if (!video) return;
    if (video.readyState >= HTMLMediaElement.HAVE_METADATA) {
      video.currentTime = start;
    } else {
      video.addEventListener('loadedmetadata', () => { video.currentTime = start; }, { once: true });
    }
    // The viewer pressed Watch or Jump, so starting playback is their choice, not autoplay.
    void video.play().catch(() => undefined);
    if (view === 'video') video.focus();
    else pendingFocus.current = 'video';
  }

  function onCardKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    event.preventDefault();
    change('minimised', 'pill');
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const index = VIEWS.indexOf(view);
    let next: View | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = VIEWS[(index + 1) % VIEWS.length];
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = VIEWS[(index - 1 + VIEWS.length) % VIEWS.length];
    else if (event.key === 'Home') next = VIEWS[0];
    else if (event.key === 'End') next = VIEWS[VIEWS.length - 1];
    if (!next) return;
    event.preventDefault();
    setView(next);
    tabRefs.current[next]?.focus();
  }

  return (
    <div className="wt-root" data-portal={portal}>
      <section
        className="wt"
        aria-labelledby={titleId}
        hidden={!open}
        onKeyDown={onCardKeyDown}
      >
        <header className="wt__head">
          <div className="wt__heading">
            <h2 id={titleId} className="wt__title">{manifest.title}</h2>
            {runningTime ? <span className="wt__duration">{runningTime}</span> : null}
          </div>
          <button
            ref={minimiseRef}
            type="button"
            className="ui-btn ui-btn--ghost ui-btn--sm ui-btn--icon wt__icon-btn"
            aria-label={t.minimise}
            onClick={() => change('minimised', 'pill')}
          >
            <Icon name="chevron-down" size={18} />
          </button>
          <button
            type="button"
            className="ui-btn ui-btn--ghost ui-btn--sm ui-btn--icon wt__icon-btn"
            aria-label={t.close}
            onClick={() => change('closed', 'pill')}
          >
            <Icon name="x" size={18} />
          </button>
        </header>

        {manifests.length > 1 ? (
          <div className="wt__chips" role="group" aria-label={t.choose}>
            {manifests.map((m, i) => (
              <button
                key={m.video}
                type="button"
                className={cx('wt__chip', i === active && 'wt__chip--on')}
                aria-pressed={i === active}
                onClick={() => setActive(i)}
              >
                {VIDEO_LABELS[m.video][locale] ?? VIDEO_LABELS[m.video].en}
              </button>
            ))}
          </div>
        ) : null}

        <div className="wt__views" role="tablist" aria-label={t.views}>
          {VIEWS.map((v) => (
            <button
              key={v}
              ref={(el) => { tabRefs.current[v] = el; }}
              id={tabId(v)}
              type="button"
              role="tab"
              className="wt__view"
              aria-selected={view === v}
              aria-controls={panelId(v)}
              tabIndex={view === v ? 0 : -1}
              onClick={() => setView(v)}
              onKeyDown={onTabKeyDown}
            >
              <Icon name={v === 'video' ? 'play' : 'list'} size={14} />
              {v === 'video' ? t.video : t.tabs}
            </button>
          ))}
        </div>

        <div id={panelId('video')} role="tabpanel" aria-labelledby={tabId('video')} className="wt__panel" hidden={view !== 'video'}>
          <video
            key={manifest.video}
            ref={videoRef}
            className="wt__video"
            src={manifest.src}
            poster={manifest.poster ?? undefined}
            preload={manifest.poster ? 'none' : 'metadata'}
            controls
            playsInline
            aria-label={manifest.title}
          >
            {manifest.captions ? <track kind="captions" srcLang="en" label={t.captions} src={manifest.captions} default /> : null}
            {t.unsupported}
          </video>
          {current ? (
            <p className="wt__here">
              <span className="wt__here-label">{t.onThisPage}</span>
              <button type="button" className="ui-btn ui-btn--secondary ui-btn--sm" onClick={() => seekTo(current.start)}>
                <Icon name="play" size={14} />
                {t.jump} {current.label} · {formatTimestamp(current.start)}
              </button>
            </p>
          ) : null}
        </div>

        <div id={panelId('tabs')} role="tabpanel" aria-labelledby={tabId('tabs')} className="wt__panel wt__panel--tabs" hidden={view !== 'tabs'} tabIndex={-1}>
          {manifest.tabs.length === 0 ? (
            <p className="wt__empty">{t.noTabs}</p>
          ) : (
            <ol className="wt__list">
              {manifest.tabs.map((tab, i) => {
                const at = formatTimestamp(tab.start);
                const here = tab === current;
                return (
                  <li key={`${tab.href}-${i}`} className={cx('wt-tab', here && 'wt-tab--here')} aria-current={here ? 'page' : undefined}>
                    <div className="wt-tab__text">
                      <span className="wt-tab__label">
                        {tab.label}
                        <span className="wt-tab__time">{at}</span>
                      </span>
                      {tab.summary ? <span className="wt-tab__summary">{tab.summary}</span> : null}
                    </div>
                    <div className="wt-tab__actions">
                      <button
                        type="button"
                        className="ui-btn ui-btn--secondary ui-btn--sm"
                        aria-label={t.watchFrom(tab.label, at)}
                        onClick={() => seekTo(tab.start)}
                      >
                        <Icon name="play" size={14} />
                        {t.watch}
                      </button>
                      <Link href={tab.href} className="ui-btn ui-btn--ghost ui-btn--sm" aria-label={t.openPage(tab.label)}>
                        {t.open}
                        <Icon name="arrow-right" size={14} />
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </section>

      <button
        ref={pillRef}
        type="button"
        className="wt-pill"
        hidden={open}
        onClick={() => change('open', 'card')}
      >
        <span className="wt-pill__icon" aria-hidden="true"><Icon name="play" size={14} /></span>
        {t.reopen}
      </button>
    </div>
  );
}
