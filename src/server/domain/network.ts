// Partner locations and services on the network map (TODO items 1 and 2).
//
// A hospital or garage sets where it is (from a Google Maps link or the phone's location) and which services it
// offers. Services take effect at once. A location goes to the network team first, so a partner cannot move its pin
// to look closer to customers; the map keeps the approved pin until then. The network team also registers new
// partners, with their services and pin, in the "pipeline" state until empanelment is complete.
//
// Both live in `insure.partners`: the approved pin in `lat`/`lng`, and in `details` the services and any location
// change waiting for approval.

import type { Ctx } from '../db.ts';
import { DomainError, ForbiddenError, audit, emit } from '../db.ts';
import { requireRole, requireUser } from '../policy.ts';
import { inIndia } from '../adapters/maps-link.ts';
import { completeTasks, createTask } from './tasks.ts';
import { notifyUser } from './notify.ts';

export const PARTNER_SERVICES = ['cashless', 'reimbursement'] as const;
export type PartnerService = (typeof PARTNER_SERVICES)[number];
export type ServiceChoice = 'cashless' | 'reimbursement' | 'both';

export const SERVICE_LABELS: Record<ServiceChoice, { en: string; hi: string; meaning: string }> = {
  cashless: { en: 'Cashless', hi: 'कैशलेस', meaning: 'We pay the hospital or garage directly. The customer pays nothing up front.' },
  reimbursement: { en: 'Reimbursement', hi: 'रीइम्बर्समेंट', meaning: 'The customer pays, then claims the money back from us.' },
  both: { en: 'Cashless and reimbursement', hi: 'कैशलेस और रीइम्बर्समेंट', meaning: 'Offers either.' },
};

export function servicesFromChoice(choice: ServiceChoice): PartnerService[] {
  return choice === 'both' ? ['cashless', 'reimbursement'] : [choice];
}

export function choiceFromServices(services: PartnerService[]): ServiceChoice {
  const cashless = services.includes('cashless');
  const reimbursement = services.includes('reimbursement');
  return cashless && reimbursement ? 'both' : reimbursement ? 'reimbursement' : 'cashless';
}

/**
 * The services a partner offers. Partners set up before services were recorded offer cashless, which is what the
 * network map showed for them until now.
 */
export function partnerServices(details: unknown, cashlessStatus: string): PartnerService[] {
  const raw = (details as { services?: unknown } | null)?.services;
  if (Array.isArray(raw)) {
    const clean = PARTNER_SERVICES.filter((s) => raw.includes(s));
    if (clean.length) return clean;
  }
  return cashlessStatus === 'not_applicable' ? ['reimbursement'] : ['cashless'];
}

export type LocationSource = 'maps_link' | 'device';
export type LocationRequest = {
  lat: number; lng: number; source: LocationSource; link: string | null;
  requestedBy: string; requestedByName: string; requestedAt: string;
};

const MAPPED_TYPES = ['hospital', 'garage'];

function checkPin(lat: number, lng: number) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new DomainError('invalid', 'The location is not a valid map pin');
  if (!inIndia(lat, lng)) throw new DomainError('invalid', 'This pin is outside India. Check the location and try again.');
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

async function ownMappedPartner(ctx: Ctx) {
  const actor = requireUser(ctx.actor);
  if (actor.userKind !== 'partner' || !actor.partnerId) throw new ForbiddenError('Only the partner can change its own details');
  const partner = await ctx.db.one<{ id: string; name: string; partner_no: string; type: string; details: Record<string, unknown> }>(
    'select id, name, partner_no, type, details from insure.partners where id = $1 for update', [actor.partnerId]);
  if (!MAPPED_TYPES.includes(partner.type)) throw new ForbiddenError('Only hospitals and garages appear on the network map');
  return { actor, partner };
}

/** The partner says which services it offers. Shown on the network map at once. */
export async function setPartnerServices(ctx: Ctx, choice: ServiceChoice) {
  if (!['cashless', 'reimbursement', 'both'].includes(choice)) throw new DomainError('invalid', 'Choose the services you offer');
  const { partner } = await ownMappedPartner(ctx);
  const before = partnerServices(partner.details, 'live');
  const after = servicesFromChoice(choice);
  await ctx.db.query(`update insure.partners set details = jsonb_set(details, '{services}', $2::jsonb), updated_at = $3, version = version + 1 where id = $1`,
    [partner.id, JSON.stringify(after), ctx.now.toISOString()]);
  audit(ctx, 'network.partner_services', 'partner', partner.partner_no, { before, after });
}

/** The partner proposes a new map pin. It waits for the network team; the map keeps the approved pin until then. */
export async function requestPartnerLocation(ctx: Ctx, input: { lat: number; lng: number; source: LocationSource; link: string | null }) {
  checkPin(input.lat, input.lng);
  if (input.source !== 'maps_link' && input.source !== 'device') throw new DomainError('invalid', 'Say where the location came from');
  const { actor, partner } = await ownMappedPartner(ctx);
  const request: LocationRequest = {
    lat: round6(input.lat), lng: round6(input.lng), source: input.source, link: input.source === 'maps_link' ? (input.link ?? '').slice(0, 2000) : null,
    requestedBy: actor.id, requestedByName: actor.name, requestedAt: ctx.now.toISOString(),
  };
  await ctx.db.query(`update insure.partners set details = jsonb_set(details, '{location_request}', $2::jsonb), updated_at = $3, version = version + 1 where id = $1`,
    [partner.id, JSON.stringify(request), ctx.now.toISOString()]);
  await createTask(ctx, {
    type: 'partner_location_review', title: `Check the new map location for ${partner.name}`, recordType: 'partner', recordId: partner.id,
    recordRef: partner.partner_no, queueRole: 'network_admin', dueAt: new Date(ctx.now.getTime() + 2 * 86400_000), priority: 3,
  });
  emit(ctx, 'network.location_requested', { recordRef: partner.partner_no, partnerIds: [partner.id] }, { lat: request.lat, lng: request.lng, source: request.source });
  audit(ctx, 'network.location_requested', 'partner', partner.partner_no, { lat: request.lat, lng: request.lng, source: request.source, link: request.link });
}

/** The partner withdraws a location change it sent. */
export async function withdrawPartnerLocation(ctx: Ctx) {
  const { partner } = await ownMappedPartner(ctx);
  if (!partner.details?.location_request) throw new DomainError('state', 'There is no location change waiting');
  await ctx.db.query(`update insure.partners set details = details - 'location_request', updated_at = $2, version = version + 1 where id = $1`, [partner.id, ctx.now.toISOString()]);
  await completeTasks(ctx, partner.id, ['partner_location_review']);
  audit(ctx, 'network.location_withdrawn', 'partner', partner.partner_no, {});
}

/** The network team approves or refuses a location change. Approving moves the pin customers see. */
export async function decidePartnerLocation(ctx: Ctx, partnerId: string, input: { approve: boolean; reason: string }) {
  const actor = requireRole(ctx.actor, 'network_admin');
  const reason = input.reason.trim();
  if (!input.approve && reason.length < 10) throw new DomainError('invalid', 'Say why the location is refused (it is shown to the partner)');
  const p = await ctx.db.one<{ name: string; partner_no: string; lat: number | null; lng: number | null; details: Record<string, unknown> }>(
    'select name, partner_no, lat::float8 as lat, lng::float8 as lng, details from insure.partners where id = $1 for update', [partnerId]);
  const request = p.details?.location_request as LocationRequest | undefined;
  if (!request) throw new DomainError('state', 'This location change was already decided or withdrawn');
  if (request.requestedBy === actor.id) throw new DomainError('four_eyes', 'Someone else must check a location you proposed', 403);
  if (input.approve) {
    checkPin(request.lat, request.lng);
    await ctx.db.query(`update insure.partners set lat = $2, lng = $3, details = details - 'location_request', updated_at = $4, version = version + 1 where id = $1`,
      [partnerId, request.lat, request.lng, ctx.now.toISOString()]);
  } else {
    await ctx.db.query(`update insure.partners set details = details - 'location_request', updated_at = $2, version = version + 1 where id = $1`, [partnerId, ctx.now.toISOString()]);
  }
  await completeTasks(ctx, partnerId, ['partner_location_review']);
  for (const u of await ctx.db.query<{ id: string }>('select id from insure.users where partner_id = $1 and active', [partnerId])) {
    await notifyUser(ctx, { userId: u.id, template: 'partner.status_changed', vars: {
      status: input.approve ? 'Map location approved. Customers now see your new pin.' : 'Map location not changed',
      reason: reason || 'Checked against your address.',
    } });
  }
  const change = { from: p.lat !== null && p.lng !== null ? { lat: p.lat, lng: p.lng } : null, to: { lat: request.lat, lng: request.lng }, source: request.source, requestedBy: request.requestedBy };
  emit(ctx, input.approve ? 'network.location_approved' : 'network.location_refused', { recordRef: p.partner_no, partnerIds: [partnerId] }, change);
  audit(ctx, input.approve ? 'network.location_approved' : 'network.location_refused', 'partner', p.partner_no, change, reason || null);
}

export type NewPartner = {
  type: 'hospital' | 'garage'; name: string; city: string; region: string; address: string;
  services: ServiceChoice; pin: { lat: number; lng: number } | null; link: string | null;
};

const PREFIX: Record<NewPartner['type'], string> = { hospital: 'HOSP', garage: 'GAR' };

/**
 * The network team registers a hospital or garage. It starts in the "pipeline" state: off the customer map until
 * empanelment is complete and the team marks it active.
 */
export async function registerPartner(ctx: Ctx, input: NewPartner) {
  requireRole(ctx.actor, 'network_admin');
  if (!MAPPED_TYPES.includes(input.type)) throw new DomainError('invalid', 'Choose hospital or garage');
  const name = input.name.trim();
  if (name.length < 3) throw new DomainError('invalid', 'Enter the partner name');
  if (input.city.trim().length < 2 || !input.region.trim()) throw new DomainError('invalid', 'Enter the city and region');
  if (input.address.trim().length < 5) throw new DomainError('invalid', 'Enter the address');
  if (input.pin) checkPin(input.pin.lat, input.pin.lng);
  const services = servicesFromChoice(input.services);
  const clash = await ctx.db.maybe('select 1 from insure.partners where lower(name) = lower($1) and lower(city) = lower($2)', [name, input.city.trim()]);
  if (clash) throw new DomainError('duplicate', `${name} in ${input.city.trim()} is already registered`);
  const prefix = PREFIX[input.type];
  const last = await ctx.db.maybe<{ n: number | null }>(
    `select max(substring(partner_no from '^${prefix}-(\\d+)$')::int) as n from insure.partners where partner_no ~ '^${prefix}-\\d+$'`);
  const partnerNo = `${prefix}-${(last?.n ?? (input.type === 'hospital' ? 9000 : 7000)) + 1}`;
  const row = await ctx.db.one<{ id: string }>(
    `insert into insure.partners(partner_no, type, name, city, region, address, lat, lng, empanelment_status, cashless_status, details, risk_score, created_at, updated_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,'pipeline',$9,$10,20,$11,$11) returning id`,
    [partnerNo, input.type, name, input.city.trim(), input.region.trim(), input.address.trim(), input.pin ? round6(input.pin.lat) : null, input.pin ? round6(input.pin.lng) : null,
      services.includes('cashless') ? 'live' : 'not_applicable', JSON.stringify({ services, location_link: input.pin ? input.link : null }), ctx.now.toISOString()]);
  emit(ctx, 'network.partner_registered', { recordRef: partnerNo, partnerIds: [row.id] }, { type: input.type, city: input.city, services });
  audit(ctx, 'network.partner_registered', 'partner', partnerNo, { type: input.type, name, city: input.city, region: input.region, services, pin: input.pin });
  return { id: row.id, partnerNo };
}
