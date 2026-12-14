'use client';

// C9 network finder: map and list of active network hospitals and garages. The list is the complete view and works
// without the map. "Use my location" sorts it nearest first; the position is read in the browser and never sent.

import Link from 'next/link';
import { useCallback, useMemo, useState } from 'react';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { Card, CardBody } from '@/ui/Card';
import { EmptyState } from '@/ui/EmptyState';
import { Icon } from '@/ui/Icon';
import { StatusChip } from '@/ui/StatusChip';
import { formatINR } from '@/server/core/money';
import { NetworkMap, type MapPartner, type MapText } from './NetworkMap';

type Geo = 'idle' | 'locating' | 'located' | 'denied' | 'unavailable';

/** Straight-line distance in km. */
function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

function formatKm(km: number, hi: boolean) {
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50).toLocaleString('en-IN')} ${hi ? 'मी' : 'm'}`;
  return `${km.toLocaleString('en-IN', { maximumFractionDigits: km < 10 ? 1 : 0 })} ${hi ? 'किमी' : 'km'}`;
}

// Rate card items as the network team names them. Room items are per day; anything else is a package price.
const RATE_LABELS: Record<string, [string, string]> = {
  room_general: ['General ward', 'जनरल वार्ड'], room_semi_private: ['Semi-private room', 'सेमी-प्राइवेट कमरा'],
  room_private: ['Private room', 'प्राइवेट कमरा'], room_icu: ['ICU', 'आईसीयू'],
  knee_replacement: ['Knee replacement', 'घुटना प्रत्यारोपण'], cataract: ['Cataract surgery', 'मोतियाबिंद सर्जरी'],
  normal_delivery: ['Normal delivery', 'सामान्य प्रसव'], caesarean_delivery: ['Caesarean delivery', 'सिज़ेरियन प्रसव'],
};
const ROOM_ORDER = ['room_general', 'room_semi_private', 'room_private', 'room_icu'];
const roomRank = (key: string) => { const i = ROOM_ORDER.indexOf(key); return i < 0 ? ROOM_ORDER.length : i; }; // unknown rooms last
const rateLabel = (key: string, hi: boolean) => RATE_LABELS[key]?.[hi ? 1 : 0] ?? key.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

const directionsUrl = (p: MapPartner) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
// Partners without recorded services offer cashless, as the map showed before services were recorded.
const offersCashless = (p: MapPartner) => !p.services || p.services.includes('cashless');
const offersReimbursement = (p: MapPartner) => Boolean(p.services?.includes('reimbursement'));

// `claimLines`: the policy lines the customer holds. "Start a claim here" shows only where a claim could start.
export function NetworkFinder({ partners, claimLines, locale }: { partners: MapPartner[]; claimLines: Array<'health' | 'motor'>; locale: 'en' | 'hi' }) {
  const hi = locale === 'hi';
  const [geo, setGeo] = useState<Geo>('idle');
  const [userAt, setUserAt] = useState<{ lat: number; lng: number } | null>(null);
  const [mapFailed, setMapFailed] = useState(false);
  const [focus, setFocus] = useState<{ number: string; seq: number } | null>(null);
  const [active, setActive] = useState<string | null>(null);

  const distances = useMemo(() => {
    const out = new Map<string, number>();
    if (!userAt) return out;
    for (const p of partners) if (p.lat !== null && p.lng !== null) out.set(p.number, haversineKm(userAt, { lat: p.lat, lng: p.lng }));
    return out;
  }, [partners, userAt]);

  const nearestFirst = useMemo(() => [...partners].sort((a, b) => (distances.get(a.number) ?? Infinity) - (distances.get(b.number) ?? Infinity)), [partners, distances]);
  // What the map frames around the customer: the nearest partner, plus others nearly as close (within 10 km or twice
  // the nearest distance), at most three. A partner in another city never pulls the view out to the whole state.
  const nearest = useMemo(() => {
    const ranked = nearestFirst.filter((p) => distances.has(p.number));
    if (!ranked.length) return [];
    const reach = Math.max(10, 2 * distances.get(ranked[0].number)!);
    return ranked.filter((p) => distances.get(p.number)! <= reach).slice(0, 3).map((p) => p.number);
  }, [nearestFirst, distances]);
  const byCity = useMemo(() => {
    const m = new Map<string, MapPartner[]>();
    for (const p of partners) m.set(p.city, [...(m.get(p.city) ?? []), p]);
    return m;
  }, [partners]);

  const typeLabel = useCallback((t: MapPartner['type']) => (t === 'hospital' ? (hi ? 'अस्पताल' : 'Hospital') : (hi ? 'गैराज' : 'Garage')), [hi]);
  const cashlessLabel = useCallback((c: MapPartner['cashless']) => (c === 'live' ? (hi ? 'कैशलेस उपलब्ध' : 'Cashless available') : c === 'suspended' ? (hi ? 'कैशलेस निलंबित' : 'Cashless suspended') : null), [hi]);
  const distanceText = useCallback((number: string) => {
    const km = distances.get(number);
    return km === undefined ? null : `${formatKm(km, hi)} ${hi ? 'दूर' : 'away'}`;
  }, [distances, hi]);

  const mapText: MapText = useMemo(() => ({
    region: hi ? 'नेटवर्क अस्पतालों और गैराज का नक्शा' : 'Map of network hospitals and garages',
    loading: hi ? 'नक्शा लोड हो रहा है…' : 'Loading map…',
    yourLocation: hi ? 'आपकी लोकेशन' : 'Your location',
    typeLabel,
    cashlessLabel,
    directions: hi ? 'रास्ता देखें' : 'Directions',
    newTab: hi ? '(नए टैब में खुलेगा)' : '(opens in a new tab)',
    distance: distanceText,
  }), [hi, typeLabel, cashlessLabel, distanceText]);

  const locate = () => {
    if (!('geolocation' in navigator)) { setGeo('unavailable'); return; }
    setGeo('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => { setUserAt({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setGeo('located'); },
      (err) => setGeo(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable'),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  };
  const clearLocation = () => { setUserAt(null); setGeo('idle'); };
  const onMapFail = useCallback(() => setMapFailed(true), []);
  const onMapSelect = useCallback((number: string) => setActive(number), []);
  const showOnMap = (number: string) => {
    setActive(number);
    setFocus((f) => ({ number, seq: (f?.seq ?? 0) + 1 }));
  };

  const hasPins = partners.some((p) => p.lat !== null && p.lng !== null);
  const status = geo === 'locating' ? (hi ? 'आपकी लोकेशन ढूँढ रहे हैं…' : 'Finding your location…')
    : geo === 'located' ? (hi ? 'आपसे दूरी के अनुसार, सीधी रेखा में।' : 'Sorted by distance from you, in a straight line.')
    : geo === 'denied' ? (hi ? 'लोकेशन की अनुमति बंद है। दूरी के अनुसार देखने के लिए ब्राउज़र में इसे चालू करें।' : 'Location access is off. Allow it in your browser to sort by distance.')
    : geo === 'unavailable' ? (hi ? 'आपकी लोकेशन नहीं मिल सकी। फिर कोशिश करें या शहर के अनुसार देखें।' : 'We could not find your location. Try again, or browse by city.')
    : (hi ? 'आपकी लोकेशन इसी डिवाइस पर रहती है।' : 'Your location stays on this device.');

  const card = (p: MapPartner) => {
    const cashless = cashlessLabel(p.cashless);
    const distance = distanceText(p.number);
    const pinned = p.lat !== null && p.lng !== null;
    const rates = Object.entries(p.rates ?? {}).filter(([, v]) => typeof v === 'number' && v > 0);
    const rooms = rates.filter(([k]) => k.startsWith('room_')).sort(([a], [b]) => roomRank(a) - roomRank(b));
    const packages = rates.filter(([k]) => !k.startsWith('room_'));
    // A garage is offered for new claims only while it takes cashless repairs.
    const claimable = p.type === 'hospital' ? claimLines.includes('health') : p.cashless === 'live' && claimLines.includes('motor');
    return (
      <li key={p.number}>
        <Card className={active === p.number ? 'cp-partner-card is-active' : 'cp-partner-card'}>
          <CardBody className="cp-partner">
            <div className="cp-partner__row">
              <span className="cp-partner__icon" data-type={p.type}><Icon name={p.type === 'hospital' ? 'hospital' : 'wrench'} size={18} /></span>
              <span className="pg-stack pg-stack--tight cp-partner__text">
                <h3 className="pg-linkcard__title">{p.name}</h3>
                <span className="pg-small pg-muted">{typeLabel(p.type)} · {p.city}</span>
                {p.address ? <span className="pg-small">{p.address}</span> : null}
              </span>
              {distance ? <span className="cp-partner__distance">{distance}</span> : null}
            </div>
            {(cashless && offersCashless(p)) || offersReimbursement(p) ? (
              <div className="pg-cluster">
                {cashless && offersCashless(p) ? <StatusChip tone={p.cashless === 'live' ? 'good' : 'warning'} size="sm">{cashless}</StatusChip> : null}
                {offersReimbursement(p) ? <StatusChip tone="info" size="sm">{hi ? 'रीइम्बर्समेंट उपलब्ध' : 'Reimbursement available'}</StatusChip> : null}
              </div>
            ) : null}
            {rooms.length || packages.length ? (
              <dl className="cp-rates">
                {rooms.length ? <div><dt>{hi ? 'कमरे का किराया, प्रति दिन' : 'Room rent a day'}</dt><dd>{rooms.map(([k, v]) => `${rateLabel(k, hi)} ${formatINR(v, { locale })}`).join(' · ')}</dd></div> : null}
                {packages.length ? <div><dt>{hi ? 'तय पैकेज दरें' : 'Agreed package rates'}</dt><dd>{packages.map(([k, v]) => `${rateLabel(k, hi)} ${formatINR(v, { locale })}`).join(' · ')}</dd></div> : null}
              </dl>
            ) : null}
            {pinned || claimable ? (
              <div className="pg-actions cp-partner__actions">
                {pinned && !mapFailed ? <Button size="sm" variant="secondary" icon="map-pin" onClick={() => showOnMap(p.number)}>{hi ? 'नक्शे पर देखें' : 'Show on map'}</Button> : null}
                {pinned ? (
                  <a className="ui-btn ui-btn--ghost ui-btn--sm" href={directionsUrl(p)} target="_blank" rel="noopener noreferrer">
                    <Icon name="external" size={16} /> {mapText.directions}<span className="visually-hidden"> {mapText.newTab}</span>
                  </a>
                ) : null}
                {claimable ? (
                  <Link className="ui-btn ui-btn--ghost ui-btn--sm" href={`/c/claims/new?partner=${encodeURIComponent(p.number)}`}>
                    <Icon name="plus" size={16} /> {hi ? 'यहाँ के लिए क्लेम करें' : 'Start a claim here'}<span className="visually-hidden">: {p.name}</span>
                  </Link>
                ) : null}
              </div>
            ) : null}
          </CardBody>
        </Card>
      </li>
    );
  };

  return (
    <div className="pg-stack pg-stack--loose">
      <div className="cp-locate">
        {geo === 'located'
          ? <Button size="sm" variant="secondary" icon="list" onClick={clearLocation}>{hi ? 'शहर के अनुसार दिखाएँ' : 'Show by city'}</Button>
          : <Button size="sm" variant="primary" icon="map-pin" onClick={locate} disabled={geo === 'locating'} aria-describedby="cp-locate-status">
              {geo === 'locating' ? (hi ? 'ढूँढ रहे हैं…' : 'Locating…') : (hi ? 'मेरे पास खोजें' : 'Find near me')}
            </Button>}
        <p id="cp-locate-status" className={`pg-small ${geo === 'denied' || geo === 'unavailable' ? 'cp-locate__warn' : 'pg-muted'}`} role="status" aria-live="polite">{status}</p>
      </div>

      {hasPins && !mapFailed ? (
        <div className="pg-stack pg-stack--tight">
          <NetworkMap partners={partners} selected={focus} onSelect={onMapSelect} userAt={userAt} nearest={nearest} text={mapText} onFail={onMapFail} />
          <ul className="cp-map__legend" aria-label={hi ? 'नक्शे के संकेत' : 'Map key'}>
            <li><span className="cp-map__key" data-type="hospital" data-cashless="live" aria-hidden="true"><Icon name="hospital" size={12} strokeWidth={2.25} /></span>{typeLabel('hospital')}</li>
            <li><span className="cp-map__key" data-type="garage" data-cashless="live" aria-hidden="true"><Icon name="wrench" size={12} strokeWidth={2.25} /></span>{typeLabel('garage')}</li>
            <li><span className="cp-map__swatch" data-cashless="live" aria-hidden="true" />{cashlessLabel('live')}</li>
            <li><span className="cp-map__swatch" data-cashless="suspended" aria-hidden="true" />{cashlessLabel('suspended')}</li>
            {userAt ? <li><span className="cp-map__swatch cp-map__swatch--you" aria-hidden="true" />{mapText.yourLocation}</li> : null}
          </ul>
        </div>
      ) : null}
      {mapFailed ? (
        <Alert tone="info" compact title={hi ? 'नक्शा अभी उपलब्ध नहीं है' : 'The map is not available right now'}>
          {hi ? 'सभी नेटवर्क पार्टनर नीचे दिए गए हैं।' : 'Every network partner is listed below.'}
        </Alert>
      ) : null}

      {!partners.length ? <EmptyState title={hi ? 'कोई नेटवर्क पार्टनर नहीं मिला' : 'No network partners found'} icon="map-pin" />
        : userAt ? (
          <section className="pg-stack" aria-labelledby="near-you">
            <h2 id="near-you" className="pg-section-title"><Icon name="map-pin" size={18} /> {hi ? 'आपके सबसे पास' : 'Nearest to you'}</h2>
            <ul className="cp-grid" role="list">{nearestFirst.map(card)}</ul>
          </section>
        ) : [...byCity.entries()].map(([city, list]) => (
          <section key={city} className="pg-stack" aria-labelledby={`city-${slug(city)}`}>
            <h2 id={`city-${slug(city)}`} className="pg-section-title"><Icon name="map-pin" size={18} /> {city} <span className="pg-small pg-muted">({list.length})</span></h2>
            <ul className="cp-grid" role="list">{list.map(card)}</ul>
          </section>
        ))}
    </div>
  );
}
