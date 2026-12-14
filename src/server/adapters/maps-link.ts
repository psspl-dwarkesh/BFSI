// Reads a map pin from a Google Maps link a partner pastes (TODO item 1). Long links carry the pin in the URL and are
// read straight away. Short links (maps.app.goo.gl/…) are opened on the server, following redirects only within
// Google's own map hosts, to find the full link and its pin. Nothing is guessed: when no pin can be read the caller
// says so and the partner tries another way (current location) or the network team sets it.

export type MapsPin = { lat: number; lng: number; precision: 'place' | 'view' | 'coordinates' };
export type MapsLinkResult = { ok: true; pin: MapsPin; resolvedUrl: string } | { ok: false; reason: 'not_maps' | 'no_pin' | 'outside_india' | 'unreachable' };

/** A generous box around India, so a pin pasted from the wrong place is caught before anyone sees it on the map. */
export const INDIA_BOUNDS = { minLat: 6, maxLat: 37.6, minLng: 68, maxLng: 97.5 };

export function inIndia(lat: number, lng: number) {
  return lat >= INDIA_BOUNDS.minLat && lat <= INDIA_BOUNDS.maxLat && lng >= INDIA_BOUNDS.minLng && lng <= INDIA_BOUNDS.maxLng;
}

const round = (n: number) => Math.round(n * 1e6) / 1e6;
const NUM = '(-?\\d{1,3}(?:\\.\\d+)?)';
const PAIR = new RegExp(`^\\s*${NUM}\\s*,\\s*\\+?${NUM}\\s*$`);

function pair(text: string | null | undefined): [number, number] | null {
  if (!text) return null;
  const m = PAIR.exec(text.replace(/\+/g, ' ').trim());
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? [lat, lng] : null;
}

/** Hosts a short link may lead through. Anything else is refused, so the server never fetches an arbitrary address. */
export function isMapsHost(host: string) {
  const h = host.toLowerCase();
  if (h === 'maps.app.goo.gl' || h === 'goo.gl') return true;
  return /^(?:www\.|maps\.|consent\.)?google\.(?:com|co\.in)$/.test(h);
}

const isShortLink = (u: URL) => u.hostname === 'maps.app.goo.gl' || (u.hostname === 'goo.gl' && u.pathname.startsWith('/maps'));

/** Parses a link or a typed "lat, lng" pair. Returns null when there is no pin in it. Pure: no network. */
export function pinFromText(input: string): MapsPin | null {
  const direct = pair(input);
  if (direct) return { lat: round(direct[0]), lng: round(direct[1]), precision: 'coordinates' };
  let url: URL;
  try { url = new URL(input.trim()); } catch { return null; }
  if (!isMapsHost(url.hostname)) return null;
  // Consent pages carry the real link in `continue`.
  const next = url.searchParams.get('continue');
  if (next && url.hostname.startsWith('consent.')) return pinFromText(next);
  const full = decodeURIComponent(url.pathname + url.search + url.hash);

  // 1. The place itself: "!3d<lat>!4d<lng>" in the data part of a place link.
  const place = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(full);
  if (place) return { lat: round(Number(place[1])), lng: round(Number(place[2])), precision: 'place' };
  // 2. A pin in the query: ?q=, ?query=, ?ll=, ?destination=, ?daddr=, ?center=.
  for (const key of ['q', 'query', 'll', 'destination', 'daddr', 'center']) {
    const p = pair(url.searchParams.get(key));
    if (p) return { lat: round(p[0]), lng: round(p[1]), precision: 'place' };
  }
  // 3. A pin in the path: /place/<lat>,<lng> or /search/<lat>,+<lng>.
  const segment = /\/(?:place|search)\/([^/@]+)/.exec(full);
  const inPath = segment ? pair(segment[1]) : null;
  if (inPath) return { lat: round(inPath[0]), lng: round(inPath[1]), precision: 'place' };
  // 4. Where the map was looking: "@<lat>,<lng>,<zoom>z". Close to the place, so the partner checks it on the preview.
  const view = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(full);
  if (view) return { lat: round(Number(view[1])), lng: round(Number(view[2])), precision: 'view' };
  return null;
}

type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

/** Reads the pin from any Google Maps link, opening short links on the server. */
export async function readMapsLink(input: string, fetcher: Fetcher = fetch): Promise<MapsLinkResult> {
  const text = input.trim();
  if (!text) return { ok: false, reason: 'not_maps' };
  const typed = pair(text);
  if (!typed) {
    let url: URL;
    try { url = new URL(text); } catch { return { ok: false, reason: 'not_maps' }; }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return { ok: false, reason: 'not_maps' };
    if (!isMapsHost(url.hostname)) return { ok: false, reason: 'not_maps' };
    if (isShortLink(url)) {
      let at = new URL(url.href.replace(/^http:/, 'https:'));
      for (let hop = 0; hop < 5 && isShortLink(at); hop += 1) {
        let res: Response;
        try {
          res = await fetcher(at.href, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(6000), cache: 'no-store' });
        } catch {
          return { ok: false, reason: 'unreachable' };
        }
        const location = res.headers.get('location');
        if (!location) return { ok: false, reason: res.ok ? 'no_pin' : 'unreachable' };
        const next = new URL(location, at);
        if (next.protocol !== 'https:' || !isMapsHost(next.hostname)) return { ok: false, reason: 'not_maps' };
        at = next;
      }
      const pin = pinFromText(at.href);
      if (!pin) return { ok: false, reason: 'no_pin' };
      return inIndia(pin.lat, pin.lng) ? { ok: true, pin, resolvedUrl: at.href } : { ok: false, reason: 'outside_india' };
    }
  }
  const pin = pinFromText(text);
  if (!pin) return { ok: false, reason: 'no_pin' };
  return inIndia(pin.lat, pin.lng) ? { ok: true, pin, resolvedUrl: text } : { ok: false, reason: 'outside_india' };
}

export const MAPS_LINK_MESSAGES: Record<Exclude<MapsLinkResult, { ok: true }>['reason'], string> = {
  not_maps: 'This is not a Google Maps link. In Google Maps, open your place, tap Share, then copy the link.',
  no_pin: 'We could not find a pin in this link. Open your place in Google Maps, tap Share and copy the link again, or use your current location.',
  outside_india: 'This pin is outside India. Check that you copied the link for your own place.',
  unreachable: 'We could not open this link just now. Try again in a minute, or use your current location.',
};
