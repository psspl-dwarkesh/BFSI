'use client';

// P11: where the hospital or garage sits on the customer network map, and the services it offers. A new pin comes
// from a Google Maps link (read on the server) or the phone's location, is shown back ("Is this you?"), and goes to
// the network team for approval. The map keeps the approved pin until then.

import { useActionState, useMemo, useState } from 'react';
import { Alert, Button, Card, CardBody, CardHeader, EmptyState, Input, RadioGroup, SubmitButton } from '@/ui';
import { NetworkMap, type MapPartner, type MapText } from '@/app/c/network/NetworkMap';
import { findPinAction, sendLocationAction, setServicesAction, withdrawLocationAction, type PinCheck } from './actions';

type Pin = { lat: number; lng: number };
type Candidate = Pin & { source: 'maps_link' | 'device'; link: string | null; approximate: boolean };

export type LocationCardProps = {
  partner: { number: string; name: string; city: string; type: 'hospital' | 'garage'; cashless: MapPartner['cashless']; address: string | null; pin: Pin | null };
  pending: (Pin & { requestedAt: string; requestedLabel: string; source: 'maps_link' | 'device' }) | null;
  services: 'cashless' | 'reimbursement' | 'both';
};

const MAP_TEXT: MapText = {
  region: 'Map of your location',
  loading: 'Loading the map…',
  yourLocation: 'Your location',
  typeLabel: (t) => (t === 'hospital' ? 'Hospital' : 'Garage'),
  cashlessLabel: () => null,
  directions: 'Open in Google Maps',
  newTab: '(opens in a new tab)',
  distance: () => null,
};

const SERVICE_OPTIONS = [
  { value: 'cashless', label: 'Cashless', hint: 'We pay you directly. The customer pays nothing up front.' },
  { value: 'reimbursement', label: 'Reimbursement', hint: 'The customer pays you, then claims the money back from us.' },
  { value: 'both', label: 'Both', hint: 'Customers can use either.' },
];

const googleMapsUrl = (p: Pin) => `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;

function PinMap({ partner, current, next }: { partner: LocationCardProps['partner']; current: Pin | null; next: Pin | null }) {
  const [failed, setFailed] = useState(false);
  const pins = useMemo<MapPartner[]>(() => {
    const base = { name: partner.name, city: partner.city, type: partner.type, cashless: partner.cashless, address: partner.address };
    const out: MapPartner[] = [];
    if (current) out.push({ ...base, number: 'current', name: next ? `${partner.name} (pin customers see now)` : partner.name, lat: current.lat, lng: current.lng, pinTone: next ? 'current' : undefined });
    if (next) out.push({ ...base, number: 'next', name: `${partner.name} (new pin)`, cashless: 'live', lat: next.lat, lng: next.lng });
    return out;
  }, [partner, current, next]);
  if (failed) return <Alert tone="info">The map cannot be shown on this device. The location is {next ? `${next.lat}, ${next.lng}` : current ? `${current.lat}, ${current.lng}` : 'not set'}.</Alert>;
  return <NetworkMap size="pin" partners={pins} selected={null} onSelect={() => {}} userAt={null} nearest={[]} text={MAP_TEXT} onFail={() => setFailed(true)} />;
}

function PinLegend({ both }: { both: boolean }) {
  if (!both) return null;
  return (
    <ul className="cp-map__legend" role="list">
      <li><span className="cp-map__swatch" data-cashless="current" aria-hidden="true" />Pin customers see now</li>
      <li><span className="cp-map__swatch" aria-hidden="true" />New pin</li>
    </ul>
  );
}

export function LocationCard({ partner, pending, services }: LocationCardProps) {
  const [check, findPin] = useActionState<PinCheck, FormData>(findPinAction, { error: null, pin: null });
  const [sendError, send] = useActionState(sendLocationAction, null);
  const [servicesState, saveServices] = useActionState(setServicesAction, { error: null, saved: false });
  const [device, setDevice] = useState<Candidate | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  // The link result the partner said "No" to. Each search returns a new result, so the same link can be tried again.
  const [dismissed, setDismissed] = useState<PinCheck | null>(null);

  const fromLink: Candidate | null = check.pin && dismissed !== check ? { ...check.pin, source: 'maps_link' } : null;
  const candidate = device ?? fromLink;

  const useDevice = () => {
    setGeoError(null);
    if (!('geolocation' in navigator)) { setGeoError('This browser cannot share its location. Paste a Google Maps link instead.'); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const round = (n: number) => Math.round(n * 1e6) / 1e6;
        setDevice({ lat: round(pos.coords.latitude), lng: round(pos.coords.longitude), source: 'device', link: null, approximate: pos.coords.accuracy > 100 });
      },
      (err) => {
        setLocating(false);
        setGeoError(err.code === err.PERMISSION_DENIED
          ? 'Location is blocked for this site. Allow it in the browser settings, or paste a Google Maps link instead.'
          : 'We could not read your location. Try again outdoors, or paste a Google Maps link instead.');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };

  const reset = () => {
    setDevice(null);
    setDismissed(check);
  };

  return (
    <>
      <Card>
        <CardHeader title="On the network map" icon="map-pin" />
        <CardBody className="pg-stack">
          {pending ? (
            <>
              <Alert tone="info" title="Waiting for the network team">
                You sent a new pin {pending.requestedLabel}, {pending.source === 'device' ? "from your phone's location" : 'from a Google Maps link'}.
                Customers see your current pin until the network team approves it, usually within 2 working days.
              </Alert>
              <PinMap partner={partner} current={partner.pin} next={pending} />
              <PinLegend both={Boolean(partner.pin)} />
              <form action={withdrawLocationAction} className="pg-actions">
                <SubmitButton size="sm" variant="secondary" pendingLabel="Withdrawing…">Withdraw this change</SubmitButton>
              </form>
            </>
          ) : candidate ? (
            <>
              <h3 className="pg-section-title">Is this you?</h3>
              <p className="pg-muted">Check the green pin is on your {partner.type === 'hospital' ? 'hospital' : 'garage'}. Customers will be sent here for directions.</p>
              {candidate.approximate ? (
                <Alert tone="warning">
                  {candidate.source === 'device'
                    ? 'Your phone could only give a rough location. Check the pin closely, or paste a Google Maps link to your place.'
                    : 'This link shows where the map was looking, not a marked place. Check the pin closely, or share the place itself from Google Maps.'}
                </Alert>
              ) : null}
              <PinMap partner={partner} current={partner.pin} next={candidate} />
              <PinLegend both={Boolean(partner.pin)} />
              {sendError ? <Alert tone="critical" role="alert">{sendError}</Alert> : null}
              <form action={send} className="pg-actions">
                <input type="hidden" name="source" value={candidate.source} />
                {candidate.source === 'maps_link'
                  ? <input type="hidden" name="link" value={candidate.link ?? ''} />
                  : <><input type="hidden" name="lat" value={candidate.lat} /><input type="hidden" name="lng" value={candidate.lng} /></>}
                <SubmitButton pendingLabel="Sending…" icon="check">Yes, send for approval</SubmitButton>
                <Button variant="ghost" onClick={reset}>No, try again</Button>
              </form>
            </>
          ) : (
            <>
              {partner.pin ? (
                <>
                  <PinMap partner={partner} current={partner.pin} next={null} />
                  <p className="pg-small pg-muted">
                    {partner.address ? `${partner.address}. ` : ''}
                    <a href={googleMapsUrl(partner.pin)} target="_blank" rel="noopener noreferrer">Open in Google Maps<span className="visually-hidden"> (opens in a new tab)</span></a>
                  </p>
                </>
              ) : (
                <EmptyState icon="map-pin" compact title="You are not on the map yet" body="Customers cannot find you on the network map until you set your location." />
              )}
              <form action={findPin} className="pg-stack pg-stack--tight">
                <Input name="link" type="url" inputMode="url" label={partner.pin ? 'Move your pin: Google Maps link' : 'Google Maps link to your place'}
                  hint="In Google Maps, open your place, tap Share, then copy the link and paste it here."
                  placeholder="https://maps.app.goo.gl/…" error={check.error ?? undefined} required />
                <div className="pg-actions">
                  <SubmitButton size="sm" pendingLabel="Finding…" icon="map-pin">Find on the map</SubmitButton>
                  <Button size="sm" variant="secondary" onClick={useDevice} disabled={locating}>{locating ? 'Reading your location…' : 'Use my current location'}</Button>
                </div>
                {geoError ? <Alert tone="warning" role="alert">{geoError}</Alert> : null}
              </form>
            </>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Services you offer" icon="check-circle" />
        <CardBody>
          <form action={saveServices} className="pg-stack">
            <RadioGroup name="services" legend="Customers see this on the network map" options={SERVICE_OPTIONS} defaultValue={services} cards required
              error={servicesState.error ?? undefined} />
            <div className="pg-actions">
              <SubmitButton size="sm" pendingLabel="Saving…">Save services</SubmitButton>
              {servicesState.saved ? <span role="status" className="pg-small pg-muted">Saved. The network map shows it now.</span> : null}
            </div>
          </form>
        </CardBody>
      </Card>
    </>
  );
}
