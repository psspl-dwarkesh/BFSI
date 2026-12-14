'use client';

// A6: one partner's new map pin, beside the pin customers see now, for the network team to approve or refuse. A pin
// moved far from the partner's address, or towards a busier area, is the thing to catch here.

import { useActionState, useMemo, useState } from 'react';
import { Alert, Input, KeyValueList, SubmitButton } from '@/ui';
import { NetworkMap, type MapPartner, type MapText } from '@/app/c/network/NetworkMap';
import { decideLocationAction } from './actions';

type Pin = { lat: number; lng: number };

export type LocationReviewProps = {
  partnerId: string;
  partner: { number: string; name: string; city: string; type: 'hospital' | 'garage'; address: string | null; cashless: MapPartner['cashless'] };
  current: Pin | null;
  next: Pin;
  source: 'maps_link' | 'device';
  link: string | null;
  requestedBy: string;
  requestedAt: string;
};

const MAP_TEXT: MapText = {
  region: 'Map comparing the current and the new location',
  loading: 'Loading the map…',
  yourLocation: 'Your location',
  typeLabel: (t) => (t === 'hospital' ? 'Hospital' : 'Garage'),
  cashlessLabel: () => null,
  directions: 'Open in Google Maps',
  newTab: '(opens in a new tab)',
  distance: () => null,
};

function distanceKm(a: Pin, b: Pin) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

function moved(km: number) {
  return km < 1 ? `${Math.round(km * 1000).toLocaleString('en-IN')} m` : `${km.toLocaleString('en-IN', { maximumFractionDigits: 1 })} km`;
}

export function LocationReview({ partnerId, partner, current, next, source, link, requestedBy, requestedAt }: LocationReviewProps) {
  const [error, decide] = useActionState(decideLocationAction, null);
  const [mapFailed, setMapFailed] = useState(false);
  const pins = useMemo<MapPartner[]>(() => {
    const base = { city: partner.city, type: partner.type, address: partner.address, cashless: partner.cashless };
    const out: MapPartner[] = [];
    if (current) out.push({ ...base, number: 'current', name: `${partner.name} (pin customers see now)`, lat: current.lat, lng: current.lng, pinTone: 'current' });
    out.push({ ...base, number: 'next', name: `${partner.name} (new pin)`, cashless: 'live', lat: next.lat, lng: next.lng });
    return out;
  }, [partner, current, next]);
  const km = current ? distanceKm(current, next) : null;

  return (
    <div className="pg-stack">
      <KeyValueList columns={2} items={[
        { label: 'Partner', value: `${partner.name} · ${partner.number}` },
        { label: 'Address on file', value: partner.address ?? 'Not recorded' },
        { label: 'New pin', value: <a href={`https://www.google.com/maps/search/?api=1&query=${next.lat},${next.lng}`} target="_blank" rel="noopener noreferrer"><span className="pg-num">{next.lat}, {next.lng}</span><span className="visually-hidden"> (opens Google Maps in a new tab)</span></a> },
        { label: 'Moved by', value: km === null ? 'First pin for this partner' : moved(km) },
        { label: 'Taken from', value: source === 'device' ? "The partner's phone location" : link ? <a href={link} target="_blank" rel="noopener noreferrer">Google Maps link<span className="visually-hidden"> (opens in a new tab)</span></a> : 'Google Maps link' },
        { label: 'Sent by', value: `${requestedBy}, ${requestedAt}` },
      ]} />
      {km !== null && km > 2 ? <Alert tone="warning">The new pin is {moved(km)} from the current one. Check it against the address before approving.</Alert> : null}
      {mapFailed ? <Alert tone="info">The map cannot be shown here. Use the links above to check the pin.</Alert>
        : <NetworkMap size="pin" partners={pins} selected={null} onSelect={() => {}} userAt={null} nearest={[]} text={MAP_TEXT} onFail={() => setMapFailed(true)} />}
      {current ? (
        <ul className="cp-map__legend" role="list">
          <li><span className="cp-map__swatch" data-cashless="current" aria-hidden="true" />Pin customers see now</li>
          <li><span className="cp-map__swatch" aria-hidden="true" />New pin</li>
        </ul>
      ) : null}
      <form action={decide} className="pg-stack pg-stack--tight">
        {error ? <Alert tone="critical" role="alert">{error}</Alert> : null}
        <input type="hidden" name="partnerId" value={partnerId} />
        <Input name="reason" label="Note to the partner" optional hint="Needed when you refuse. The partner sees it." maxLength={500} />
        <div className="pg-actions">
          <SubmitButton size="sm" name="decision" value="approve" icon="check" pendingLabel="Saving…">Approve new pin</SubmitButton>
          <SubmitButton size="sm" variant="secondary" name="decision" value="refuse" pendingLabel="Saving…">Keep the current pin</SubmitButton>
        </div>
      </form>
    </div>
  );
}
