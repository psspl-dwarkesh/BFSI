import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inIndia, isMapsHost, pinFromText, readMapsLink } from '../src/server/adapters/maps-link.ts';

test('a place link gives the place pin, not where the map was looking', () => {
  const link = 'https://www.google.com/maps/place/Sunrise+Hospital/@18.5195,73.8553,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d18.5204!4d73.8567!16s';
  assert.deepEqual(pinFromText(link), { lat: 18.5204, lng: 73.8567, precision: 'place' });
});

test('query, path and view forms are read', () => {
  assert.deepEqual(pinFromText('https://maps.google.com/?q=19.0544,72.8402'), { lat: 19.0544, lng: 72.8402, precision: 'place' });
  assert.deepEqual(pinFromText('https://www.google.com/maps/search/18.55,+73.9'), { lat: 18.55, lng: 73.9, precision: 'place' });
  assert.deepEqual(pinFromText('https://www.google.co.in/maps/@19.1,72.83,15z'), { lat: 19.1, lng: 72.83, precision: 'view' });
  assert.deepEqual(pinFromText(' 18.5204, 73.8567 '), { lat: 18.5204, lng: 73.8567, precision: 'coordinates' });
});

test('links that are not Google Maps, or carry no pin, give nothing', () => {
  assert.equal(pinFromText('https://example.com/maps/@18.5,73.8,15z'), null);
  assert.equal(pinFromText('https://www.google.com/maps/place/Sunrise+Hospital'), null);
  assert.equal(pinFromText('not a link'), null);
  assert.equal(isMapsHost('maps.google.com.evil.test'), false);
  assert.equal(isMapsHost('www.google.co.in'), true);
});

test('pins outside India are refused', async () => {
  assert.equal(inIndia(51.5, -0.12), false);
  assert.deepEqual(await readMapsLink('https://www.google.com/maps/@51.5,-0.12,15z'), { ok: false, reason: 'outside_india' });
});

test('short links are opened on the server, only through Google map hosts', async () => {
  const hops: string[] = [];
  const fetcher = async (url: string) => {
    hops.push(url);
    return new Response(null, { status: 302, headers: { location: 'https://www.google.com/maps/place/X/data=!3d18.5204!4d73.8567' } });
  };
  const result = await readMapsLink('https://maps.app.goo.gl/abc123', fetcher);
  assert.deepEqual(result, { ok: true, pin: { lat: 18.5204, lng: 73.8567, precision: 'place' }, resolvedUrl: 'https://www.google.com/maps/place/X/data=!3d18.5204!4d73.8567' });
  assert.deepEqual(hops, ['https://maps.app.goo.gl/abc123']);

  const offsite = async () => new Response(null, { status: 302, headers: { location: 'https://evil.test/@18.5,73.8,15z' } });
  assert.deepEqual(await readMapsLink('https://maps.app.goo.gl/abc123', offsite), { ok: false, reason: 'not_maps' });

  const down = async () => { throw new Error('timeout'); };
  assert.deepEqual(await readMapsLink('https://maps.app.goo.gl/abc123', down), { ok: false, reason: 'unreachable' });
});

test('long links are read without any network call', async () => {
  const never = async () => { throw new Error('should not fetch'); };
  const result = await readMapsLink('https://www.google.com/maps?q=18.5204,73.8567', never);
  assert.equal(result.ok, true);
});
