'use client';

// C9 network finder map: MapLibre GL (BSD-3-Clause) with OpenFreeMap vector tiles (no key, OpenStreetMap data).
// A flat street map: no globe, tilt or rotation, because a customer looking for a hospital needs to read streets fast.
// Pins carry the partner type (icon) and cashless status (colour). The list beside it stays the complete, accessible
// view; when WebGL or the tiles are unavailable the map reports it and the page keeps the list.

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { LngLatBoundsLike, Map as MlMap, Marker, Popup, StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import './network-map.css';

export type PartnerService = 'cashless' | 'reimbursement';

export type MapPartner = {
  number: string;
  name: string;
  city: string;
  type: 'hospital' | 'garage';
  cashless: 'live' | 'suspended' | 'not_applicable';
  address: string | null;
  lat: number | null;
  lng: number | null;
  /** Approved hospital rates in paise (room rent a day, package prices), keyed by item. */
  rates?: Record<string, number> | null;
  /** What the partner offers: cashless, reimbursement or both. */
  services?: PartnerService[];
  /** On a location check the pin in force is grey ("current"); the one being checked follows `cashless`. */
  pinTone?: 'current';
};

export type MapText = {
  region: string;
  loading: string;
  yourLocation: string;
  typeLabel: (type: MapPartner['type']) => string;
  cashlessLabel: (cashless: MapPartner['cashless']) => string | null;
  directions: string;
  newTab: string;
  distance: (number: string) => string | null;
};

const STYLES = { light: 'https://tiles.openfreemap.org/styles/positron', dark: 'https://tiles.openfreemap.org/styles/dark' };

// Same drawings as the hospital and wrench icons in src/ui/Icon.tsx (24-unit viewBox).
const GLYPH: Record<MapPartner['type'], string> = {
  hospital: '<path d="M4 21V7a1 1 0 0 1 1-1h4V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2h4a1 1 0 0 1 1 1v14"/><path d="M2 21h20"/><path d="M12 7v6M9 10h6"/><path d="M10 21v-4h4v4"/>',
  garage: '<path d="M14.5 5.5a4.5 4.5 0 0 0-6 5.6L3 16.6V21h4.4l5.5-5.5a4.5 4.5 0 0 0 5.6-6l-2.8 2.8-2.6-.4-.4-2.6z"/>',
};

const TOUCH_QUERY = '(pointer: coarse)';

const ORDER_OPS = new Set(['<', '<=', '>', '>=']);
const isGet = (v: unknown) => Array.isArray(v) && v[0] === 'get' && v.length === 2 && typeof v[1] === 'string';

/**
 * OpenFreeMap leaves some feature properties out (ranks, heights), and the style compares them with numbers, which
 * makes MapLibre warn for every such feature. Compare only where the property is a number; the features without it
 * are still left out, as before.
 */
function guardComparisons<T>(expr: T): T {
  if (!Array.isArray(expr)) return expr;
  const [op, a, b] = expr as unknown[];
  if (expr.length === 3 && typeof op === 'string' && ORDER_OPS.has(op)) {
    const prop = isGet(a) && typeof b === 'number' ? a : isGet(b) && typeof a === 'number' ? b : null;
    if (prop) return ['all', ['==', ['typeof', prop], 'number'], expr] as T;
  }
  return expr.map(guardComparisons) as T;
}

function prepareStyle(style: StyleSpecification): StyleSpecification {
  return { ...style, layers: style.layers.map((layer) => (layer.type !== 'background' && layer.filter ? { ...layer, filter: guardComparisons(layer.filter) } : layer)) };
}

/** MapLibre measures padding and offsets in CSS pixels; the page sizes everything in rem, so convert. */
function rem(n: number) {
  return n * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);
}

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

function useMatch(query: string) {
  const subscribe = useCallback((onChange: () => void) => {
    const mq = window.matchMedia(query);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}

function useTheme() {
  const subscribe = useCallback((onChange: () => void) => {
    const observer = new MutationObserver(onChange);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);
  return useSyncExternalStore<'light' | 'dark'>(subscribe, () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'), () => 'light');
}

type Pin = { marker: Marker; popup: Popup; el: HTMLDivElement; distance: HTMLElement; key: string };

function el<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, className: string, text?: string) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  parent.appendChild(node);
  return node;
}

function boundsOf(points: Array<[number, number]>): LngLatBoundsLike | null {
  if (!points.length) return null;
  const lngs = points.map((p) => p[0]);
  const lats = points.map((p) => p[1]);
  return [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
}

export function NetworkMap({ partners, selected, onSelect, userAt, nearest, text, onFail, size }: {
  partners: MapPartner[];
  /** Partner to fly to and open. Changes come from the list ("Show on map"). */
  selected: { number: string; seq: number } | null;
  onSelect: (number: string) => void;
  userAt: { lat: number; lng: number } | null;
  /** Partner numbers to frame with the customer's location, nearest first (the finder decides which are close enough). */
  nearest: string[];
  text: MapText;
  onFail: () => void;
  /** "pin": the smaller map used to check one location. */
  size?: 'pin';
}) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const mlRef = useRef<typeof import('maplibre-gl') | null>(null);
  const pins = useRef(new Map<string, Pin>());
  const youRef = useRef<Marker | null>(null);
  const framed = useRef('');
  const textRef = useRef(text);
  const selectRef = useRef(onSelect);
  const failRef = useRef(onFail);
  const [ready, setReady] = useState(false);
  const [painted, setPainted] = useState(false);
  const touch = useMatch(TOUCH_QUERY);
  const theme = useTheme();
  const themeRef = useRef(theme);

  useEffect(() => {
    textRef.current = text;
    selectRef.current = onSelect;
    failRef.current = onFail;
  });

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    let map: MlMap | null = null;
    const store = pins.current;
    if (!box.current) return;
    if (!webglAvailable()) {
      queueMicrotask(() => !cancelled && failRef.current());
      return;
    }
    const guard = setTimeout(() => !cancelled && failRef.current(), 15000);
    import('maplibre-gl')
      .then(({ default: ml }) => {
        if (cancelled || !box.current) return;
        map = new ml.Map({
          container: box.current,
          center: [78.9, 21.5],
          zoom: 4,
          minZoom: 3,
          maxZoom: 18,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          attributionControl: { compact: true },
        });
        map.setStyle(STYLES[themeRef.current], { transformStyle: (_previous, next) => prepareStyle(next) });
        map.touchZoomRotate.disableRotation();
        map.keyboard.disableRotation();
        map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right');
        map.on('styleimagemissing', ({ id }) => {
          if (map && !map.hasImage(id)) map.addImage(id, { width: 1, height: 1, data: new Uint8Array(4) });
        });
        map.on('sourcedata', function onTile(e) {
          if (!e.tile || e.source.type !== 'vector') return;
          clearTimeout(guard);
          map?.off('sourcedata', onTile);
        });
        map.once('idle', () => !cancelled && setPainted(true));
        let styled = false;
        map.on('style.load', () => { styled = true; });
        map.on('error', (e) => {
          if (!styled && /style/i.test(String((e as { error?: Error }).error?.message ?? ''))) failRef.current();
        });
        mlRef.current = ml;
        mapRef.current = map;
        setReady(true);
      })
      .catch(() => !cancelled && failRef.current());
    return () => {
      cancelled = true;
      clearTimeout(guard);
      store.forEach((p) => p.marker.remove());
      store.clear();
      youRef.current?.remove();
      youRef.current = null;
      map?.remove();
      mapRef.current = null;
      mlRef.current = null;
    };
  }, []);

  // Light or dark base map with the portal theme. Pins are DOM markers and survive the style swap.
  useEffect(() => {
    if (themeRef.current === theme) return;
    themeRef.current = theme;
    mapRef.current?.setStyle(STYLES[theme], { transformStyle: (_previous, next) => prepareStyle(next) });
  }, [theme]);

  // One finger scrolls the page on touch screens; two fingers move the map.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (touch) map.cooperativeGestures.enable();
    else map.cooperativeGestures.disable();
  }, [touch, ready]);

  // Pins follow the partner list. Only pins whose content changed are rebuilt.
  useEffect(() => {
    const map = mapRef.current;
    const ml = mlRef.current;
    if (!map || !ml || !ready) return;
    const t = textRef.current;
    const seen = new Set<string>();
    const located = partners.filter((p) => p.lat !== null && p.lng !== null);
    for (const p of located) {
      seen.add(p.number);
      const key = `${p.name}|${p.type}|${p.pinTone ?? p.cashless}|${p.lat},${p.lng}|${p.address ?? ''}|${t.directions}`; // the last part changes with the language
      const existing = pins.current.get(p.number);
      if (existing?.key === key) continue;
      existing?.marker.remove();

      const pinEl = document.createElement('div');
      pinEl.className = 'cp-map__pin';
      pinEl.dataset.type = p.type;
      pinEl.dataset.cashless = p.pinTone ?? p.cashless;
      pinEl.setAttribute('role', 'button');
      pinEl.setAttribute('tabindex', '0');
      pinEl.setAttribute('aria-expanded', 'false');
      const cashless = t.cashlessLabel(p.cashless);
      pinEl.setAttribute('aria-label', [p.name, t.typeLabel(p.type), cashless].filter(Boolean).join(', '));
      pinEl.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${GLYPH[p.type]}</svg>`;

      // The popup body is built once and updated in place, so a click on its link is never swapped out.
      const body = document.createElement('div');
      body.className = 'cp-map__popup';
      el(body, 'strong', 'cp-map__popup-name', p.name);
      el(body, 'span', 'cp-map__popup-meta', `${t.typeLabel(p.type)} · ${p.city}`);
      if (p.address) el(body, 'span', 'cp-map__popup-meta', p.address);
      if (cashless) el(body, 'span', `cp-map__popup-status cp-map__popup-status--${p.cashless}`, cashless);
      const distance = el(body, 'span', 'cp-map__popup-meta');
      const link = el(body, 'a', 'cp-map__popup-link', t.directions);
      link.href = `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      el(link, 'span', 'visually-hidden', ` ${t.newTab}`);

      const popup = new ml.Popup({ offset: rem(1.25), closeButton: false, focusAfterOpen: false, maxWidth: '17rem' }).setDOMContent(body);
      const marker = new ml.Marker({ element: pinEl, anchor: 'center' }).setLngLat([p.lng!, p.lat!]).setPopup(popup).addTo(map);
      popup.on('open', () => {
        pinEl.setAttribute('aria-expanded', 'true');
        selectRef.current(p.number);
      });
      popup.on('close', () => pinEl.setAttribute('aria-expanded', 'false'));
      pinEl.addEventListener('keydown', (ev) => {
        if (ev.key !== 'Enter' && ev.key !== ' ') return;
        ev.preventDefault(); // also stops MapLibre's own key toggle, which would close it again
        marker.togglePopup();
        if (popup.isOpen()) link.focus({ preventScroll: true });
      });
      body.addEventListener('keydown', (ev) => {
        if (ev.key !== 'Escape') return;
        ev.stopPropagation();
        if (popup.isOpen()) marker.togglePopup();
        pinEl.focus({ preventScroll: true });
      });
      pins.current.set(p.number, { marker, popup, el: pinEl, distance, key });
    }
    for (const [number, pin] of pins.current) {
      if (!seen.has(number)) {
        pin.marker.remove();
        pins.current.delete(number);
      }
    }
    // Frame the partners on first paint and whenever the filter changes the set (not on a refresh of the same set).
    const signature = located.map((p) => p.number).sort().join(',');
    if (signature !== framed.current) {
      framed.current = signature;
      const bounds = boundsOf(located.map((p) => [p.lng!, p.lat!]));
      // A location check frames close enough to read the street.
      if (bounds) map.fitBounds(bounds, { padding: rem(3), maxZoom: size === 'pin' ? 16 : 13, duration: 0 });
    }
  }, [partners, ready, size]);

  // Distances in the popups follow the customer's location.
  useEffect(() => {
    if (!ready) return;
    for (const [number, pin] of pins.current) pin.distance.textContent = textRef.current.distance(number) ?? '';
  }, [userAt, partners, ready]);

  // The customer's location: a marker, and the view framed on it with the nearest partners.
  useEffect(() => {
    const map = mapRef.current;
    const ml = mlRef.current;
    if (!map || !ml || !ready) return;
    youRef.current?.remove();
    youRef.current = null;
    if (!userAt) return;
    const you = document.createElement('div');
    you.className = 'cp-map__you';
    you.setAttribute('role', 'img');
    you.setAttribute('aria-label', textRef.current.yourLocation);
    youRef.current = new ml.Marker({ element: you, anchor: 'center' }).setLngLat([userAt.lng, userAt.lat]).addTo(map);
    const points: Array<[number, number]> = [[userAt.lng, userAt.lat]];
    for (const number of nearest) {
      const at = pins.current.get(number)?.marker.getLngLat();
      if (at) points.push([at.lng, at.lat]);
    }
    const bounds = boundsOf(points);
    if (bounds) map.fitBounds(bounds, { padding: rem(3), maxZoom: 14, duration: 800 });
  }, [userAt, nearest, ready]);

  // "Show on map" from the list: fly there and open the pin.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !selected) return;
    const pin = pins.current.get(selected.number);
    if (!pin) return;
    box.current?.scrollIntoView({ block: 'nearest' }); // instant: the fly-to is the motion, and it honours reduced motion
    map.flyTo({ center: pin.marker.getLngLat(), zoom: Math.max(map.getZoom(), 14), duration: 900 });
    pins.current.forEach((p) => { if (p !== pin && p.popup.isOpen()) p.marker.togglePopup(); });
    if (!pin.popup.isOpen()) pin.marker.togglePopup();
    pin.el.focus({ preventScroll: true });
  }, [selected, ready]);

  return (
    <div className={size === 'pin' ? 'cp-map cp-map--pin' : 'cp-map'}>
      <div ref={box} className="cp-map__canvas" role="region" aria-label={text.region} />
      {!painted ? <div className="cp-map__loading" aria-hidden="true"><span className="pg-small pg-muted">{text.loading}</span></div> : null}
    </div>
  );
}
