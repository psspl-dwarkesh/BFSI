// Fill a claim from photos (C3 start a claim; §6.1 first notice of loss with §6.2 document reading and §6.8 guided
// capture). While starting a claim, a customer can add photos:
//   health  a photo or PDF of the final hospital bill or the discharge summary is read with the document reader
//           (adapters/ocr.ts, engines/doc-reading.ts). Hospital name, admission and discharge dates, diagnosis and bill
//           total fill the form only when read with at least the confidence the claim pipeline itself requires.
//   motor   photos of the damage go to a vision model (adapters/vision.ts) that only suggests which panels from the
//           form's own list look damaged, and how badly. Its answer is validated here with a strict schema: anything
//           outside the list is dropped and an answer that mentions money is thrown away whole. The amount still
//           comes from the guided estimate's price table, from the parts the customer confirms.
// Nothing here decides anything. Every value is shown to the customer, who checks and corrects it before submitting.
// Photos wait in insure.claim_photo_uploads until the claim is submitted, then go through the same upload path as the
// documents page (documents.ts: size, type, virus scan, reading, checks), so nobody uploads them twice. Each fill is
// kept in insure.claim_photo_fills with its engine or model and version, the photos used, the raw output, the
// validated suggestion and what the customer confirmed (rule 5).

import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Ctx, Db } from '../../db.ts';
import { DomainError, ForbiddenError, audit } from '../../db.ts';
import type { UserActor } from '../../core/types.ts';
import { failureToggles, virusScan } from '../../adapters/index.ts';
import { MAX_VISION_PHOTOS, type DamageVisionOutcome, type VisionPanel } from '../../adapters/vision.ts';
import { assessQuality, classifyText, readFields, type OcrLine, type OcrReading } from '../../engines/doc-reading.ts';
import { liveConfig, type ClaimThresholds } from '../../config.ts';
import { isoDate } from '../../clock.ts';
import { MAX_UPLOAD_BYTES, uploadDocument } from './documents.ts';
import { checklistFor, type DraftFields } from './intake.ts';
import type { ClaimRow } from './common.ts';

export const HEALTH_FILL_ENGINE = 'rule:photo-fill-health@2026.12';
export const MOTOR_FILL_ENGINE = 'model:photo-damage-panels@2026.12';

export type PhotoPurpose = 'health' | 'motor';
export type HealthDocType = 'final_bill' | 'discharge_summary';
export const HEALTH_DOC_TYPES: readonly HealthDocType[] = ['final_bill', 'discharge_summary'];
export const MAX_HEALTH_PHOTOS = HEALTH_DOC_TYPES.length; // one photo or PDF per document, as on the documents page
export const MAX_MOTOR_PHOTOS = MAX_VISION_PHOTOS;
/** Server actions accept about 1 MB; the form shrinks photos below this on the phone before sending. */
export const MAX_STAGED_BYTES = Math.min(1_000_000, MAX_UPLOAD_BYTES);
export const STAGED_MIME: Record<PhotoPurpose, readonly string[]> = {
  health: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
  motor: ['image/jpeg', 'image/png', 'image/webp'],
};
const STAGED_HOURS = 24;
const MAX_PHOTOS_PER_HOUR = 30;
const MAX_SUGGESTIONS_PER_HOUR = 8;

// ------------------------------------------------------------------------------------------------ health: reading

export type HealthFillKey = 'hospitalName' | 'admissionDate' | 'dischargeDate' | 'diagnosis' | 'billTotal';
export const HEALTH_FILL_KEYS: readonly HealthFillKey[] = ['hospitalName', 'admissionDate', 'dischargeDate', 'diagnosis', 'billTotal'];

type ReadValue = { value: string; confidence: number };
/** What one photo showed, field by field, with the confidence each was read with. Values come only from the photo. */
export type HealthPhotoRead = {
  readable: boolean;
  reason: 'could_not_read' | 'no_text' | 'blurred' | null;
  docTypeGuess: HealthDocType | null;
  values: Partial<Record<HealthFillKey, ReadValue>>;
  engine: string;
  method: string;
};

const HOSPITAL_WORD = /\b(?:hospitals?|nursing\s*home|medical\s*(?:centre|center|college|institute)|clinic|health\s*care|healthcare|medicity|infirmary|sanatorium)\b/i;
const NOT_A_NAME = /\b(?:bill|invoice|receipt|summary|patient|name|date|discharge|admission|ward|bed|room|gstin|phone|tel|ph\.?|email|www\.|road|rd\.|street|nagar)\b|[:@]/i;
const FREE_TEXT_FACTOR = 0.92; // same discount the document reader gives a value found without a fixed label

function titleCase(text: string): string {
  if (/[a-z]/.test(text)) return text;
  return text.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

/** The hospital's name: a line near the top of the first page that names a hospital, nursing home or clinic. */
export function findHospitalName(lines: OcrLine[]): ReadValue | null {
  const top = lines.filter((l) => l.page === 1 && l.text.trim()).slice(0, 6);
  for (const line of top) {
    const text = line.text.replace(/\s+/g, ' ').replace(/^[\s:.\-–|]+|[\s:.\-–|]+$/g, '').trim();
    if (!HOSPITAL_WORD.test(text) || NOT_A_NAME.test(text)) continue;
    if (text.replace(/[^A-Za-z]/g, '').length < 6 || text.length > 90) continue;
    return { value: titleCase(text), confidence: Math.round(line.confidence * FREE_TEXT_FACTOR * 100) / 100 };
  }
  return null;
}

/**
 * Reads one health photo for the fields the claim form has. Values come only from the document: nothing the claim or
 * the customer already said is passed in. `confidencePenalty` is the low-confidence failure toggle, as on upload.
 */
export function readHealthPhoto(reading: OcrReading, opts: { confidencePenalty?: number } = {}): HealthPhotoRead {
  const quality = assessQuality('final_bill', reading);
  const base = { readable: quality.readable, reason: quality.reason, engine: reading.engine, method: reading.method };
  if (!quality.readable) return { ...base, docTypeGuess: null, values: {} };
  const penalty = opts.confidencePenalty ?? 0;
  const summary = readFields('discharge_summary', reading, {}, { confidencePenalty: penalty });
  const bill = readFields('final_bill', reading, {}, { confidencePenalty: penalty });
  const pick = (fields: typeof summary.fields, key: string): ReadValue | undefined => {
    const f = fields.find((x) => x.key === key && x.found && x.value);
    return f ? { value: f.value, confidence: f.confidence } : undefined;
  };
  const hospital = findHospitalName(reading.lines);
  const values: HealthPhotoRead['values'] = {
    admissionDate: pick(summary.fields, 'admission_date'),
    dischargeDate: pick(summary.fields, 'discharge_date'),
    diagnosis: pick(summary.fields, 'diagnosis'),
    billTotal: pick(bill.fields, 'total'),
    hospitalName: hospital ? { value: hospital.value, confidence: Math.max(0, Math.round((hospital.confidence - penalty) * 100) / 100) } : undefined,
  };
  for (const key of HEALTH_FILL_KEYS) if (!values[key]) delete values[key];
  const cls = classifyText(reading.text);
  const billScore = cls.scores.final_bill ?? 0;
  const summaryScore = cls.scores.discharge_summary ?? 0;
  // On a tie the printed heading decides: a final bill often also carries the discharge date, so the keyword counts
  // alone can draw.
  const heading = reading.lines.slice(0, 4).map((l) => l.text.toLowerCase()).join(' ');
  const titledBill = /\b(final|ip|inpatient|hospital) bill\b/.test(heading);
  const titledSummary = /\bdischarge summary\b/.test(heading);
  const docTypeGuess: HealthDocType | null = billScore > summaryScore ? 'final_bill' : summaryScore > billScore ? 'discharge_summary'
    : titledBill && !titledSummary ? 'final_bill' : titledSummary && !titledBill ? 'discharge_summary'
      : values.billTotal && !values.dischargeDate ? 'final_bill' : values.dischargeDate && !values.billTotal ? 'discharge_summary' : null;
  return { ...base, docTypeGuess, values };
}

// ------------------------------------------------------------------------------------------------ health: merging

export type FillState = 'filled' | 'not_found' | 'unsure' | 'conflict';
export type FillSlot = { key: HealthFillKey; state: FillState; value: string; confidence: number; uploadId: string | null };
export type FillThresholds = { general: number; amount: number };

const MAX_BILL_RUPEES = 10_00_00_000; // ₹10 crore: anything larger is a misread

function plausible(key: HealthFillKey, value: string, today: string): boolean {
  if (key === 'admissionDate' || key === 'dischargeDate') return /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= '2000-01-01' && value <= today;
  if (key === 'billTotal') {
    const rupees = Number(value);
    return Number.isFinite(rupees) && rupees > 0 && rupees <= MAX_BILL_RUPEES;
  }
  return value.trim().replace(/[^\p{L}]/gu, '').length >= 2;
}

function sameValue(key: HealthFillKey, a: string, b: string): boolean {
  if (key === 'billTotal') return Math.round(Number(a) * 100) === Math.round(Number(b) * 100);
  return a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Turns what each photo read into one value per form field. A field is filled only when read at or above the
 * pipeline's own confidence threshold (the stricter amount threshold for the bill total), looks plausible, and every
 * photo that read it confidently agrees. Otherwise it is left empty and says why.
 */
export function mergeHealthFill(photos: Array<{ id: string; read: HealthPhotoRead }>, thresholds: FillThresholds, today: string): Record<HealthFillKey, FillSlot> {
  const out = {} as Record<HealthFillKey, FillSlot>;
  for (const key of HEALTH_FILL_KEYS) {
    const threshold = key === 'billTotal' ? Math.max(thresholds.amount, thresholds.general) : thresholds.general;
    const found = photos.flatMap((p) => (p.read.values[key] ? [{ ...p.read.values[key]!, uploadId: p.id }] : []));
    const confident = found.filter((c) => c.confidence >= threshold && plausible(key, c.value, today)).sort((a, b) => b.confidence - a.confidence);
    const empty = { key, value: '', confidence: 0, uploadId: null };
    if (!found.length) out[key] = { ...empty, state: 'not_found' };
    else if (!confident.length) out[key] = { ...empty, state: 'unsure', confidence: Math.max(...found.map((c) => c.confidence)) };
    else if (confident.some((c) => !sameValue(key, c.value, confident[0].value))) out[key] = { ...empty, state: 'conflict' };
    else out[key] = { key, state: 'filled', value: confident[0].value, confidence: confident[0].confidence, uploadId: confident[0].uploadId };
  }
  const admitted = out.admissionDate;
  const discharged = out.dischargeDate;
  if (admitted.state === 'filled' && discharged.state === 'filled' && discharged.value < admitted.value) {
    out.dischargeDate = { key: 'dischargeDate', state: 'unsure', value: '', confidence: discharged.confidence, uploadId: null };
  }
  return out;
}

const GENERIC_NAME_WORDS = new Set(['hospital', 'hospitals', 'multispecialty', 'multispeciality', 'multi', 'speciality', 'specialty', 'super', 'superspeciality',
  'nursing', 'home', 'clinic', 'medical', 'centre', 'center', 'healthcare', 'institute', 'of', 'and', 'the', 'pvt', 'ltd', 'private', 'limited', 'trust']);

function nameTokens(name: string): string[] {
  return name.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 1);
}

function closeEnough(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0; let j = 0; let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i += 1; j += 1; continue; }
    edits += 1;
    if (edits > 1) return false;
    if (a.length > b.length) i += 1; else if (b.length > a.length) j += 1; else { i += 1; j += 1; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/**
 * The network hospital a read name points to: every distinctive word of the network name (not "hospital", "super
 * speciality" and the like) appears in what was read, allowing one misread letter. Only a single clear match counts.
 */
export function matchNetworkHospital(readName: string, hospitals: ReadonlyArray<{ partnerNo: string; name: string }>): string | null {
  const read = nameTokens(readName);
  const compactRead = read.join('');
  const matches = hospitals.filter((h) => {
    const distinctive = nameTokens(h.name).filter((w) => !GENERIC_NAME_WORDS.has(w));
    if (!distinctive.length) return false;
    return distinctive.every((d) => read.some((r) => closeEnough(r, d))) || compactRead.includes(distinctive.join(''));
  });
  return matches.length === 1 ? matches[0].partnerNo : null;
}

// ------------------------------------------------------------------------------------------------ motor: validation

export type Severity = 'minor' | 'moderate' | 'severe';
export type SuggestedPanel = { panel: string; severity: Severity; photos: number[] };
export type DamageSuggestion = { vehicleVisible: boolean; panels: SuggestedPanel[] };
export type DroppedPanel = { panel: string; reason: 'not_in_list' | 'duplicate' | 'no_vehicle' };

/** The only shape accepted from the model. Unknown keys anywhere fail the whole answer. */
export const DamageAnswerSchema = z.strictObject({
  vehicle_visible: z.boolean(),
  panels: z.array(z.strictObject({
    panel: z.string().min(1).max(60),
    severity: z.enum(['minor', 'moderate', 'severe']),
    photos: z.array(z.number().int()).max(20), // numbers outside the photos sent are dropped below
  })).max(40),
});

const MONEY_KEY = /amount|cost|price|paise|rupee|inr|estimate|total|payable|money|currency|fee|charge|value|labou?r/i;
const MONEY_TEXT = /₹|\brs\.?\s*\d|\binr\b|rupee|\d\s*\/-|\b\d[\d,.]*\s*(?:lakh|lac|crore|k)\b/i;

/** True when the answer carries anything that looks like money, in a key or in any text. */
export function containsAmount(raw: unknown): boolean {
  if (typeof raw === 'string') return MONEY_TEXT.test(raw);
  if (Array.isArray(raw)) return raw.some(containsAmount);
  if (raw && typeof raw === 'object') return Object.entries(raw).some(([k, v]) => MONEY_KEY.test(k) || containsAmount(v));
  return false;
}

const SEVERITY_RANK: Record<Severity, number> = { minor: 1, moderate: 2, severe: 3 };

/**
 * Validates the model's answer. An answer that mentions money, or does not match the schema exactly, is rejected
 * whole. Panels not on the form's list are dropped (and recorded); a panel named twice keeps its worst severity.
 */
export function parseDamageSuggestion(raw: unknown, allowed: ReadonlyArray<string>, photoCount: number):
  { ok: true; suggestion: DamageSuggestion; dropped: DroppedPanel[] } | { ok: false; reason: 'amounts' | 'shape' } {
  if (containsAmount(raw)) return { ok: false, reason: 'amounts' };
  const parsed = DamageAnswerSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: 'shape' };
  const listed = new Set(allowed);
  const dropped: DroppedPanel[] = [];
  const kept = new Map<string, SuggestedPanel>();
  for (const p of parsed.data.panels) {
    if (!listed.has(p.panel)) { dropped.push({ panel: p.panel.slice(0, 60), reason: 'not_in_list' }); continue; }
    if (!parsed.data.vehicle_visible) { dropped.push({ panel: p.panel, reason: 'no_vehicle' }); continue; }
    const photos = [...new Set(p.photos.filter((n) => n >= 1 && n <= photoCount))].sort((a, b) => a - b);
    const prior = kept.get(p.panel);
    if (prior) {
      dropped.push({ panel: p.panel, reason: 'duplicate' });
      if (SEVERITY_RANK[p.severity] > SEVERITY_RANK[prior.severity]) prior.severity = p.severity;
      prior.photos = [...new Set([...prior.photos, ...photos])].sort((a, b) => a - b);
      continue;
    }
    kept.set(p.panel, { panel: p.panel, severity: p.severity, photos });
  }
  const order = new Map(allowed.map((k, i) => [k, i]));
  const panels = [...kept.values()].sort((a, b) => (order.get(a.panel) ?? 0) - (order.get(b.panel) ?? 0));
  return { ok: true, suggestion: { vehicleVisible: parsed.data.vehicle_visible, panels }, dropped };
}

export type PanelChanges = {
  kept: string[]; added: string[]; removed: string[];
  severityChanged: Array<{ panel: string; from: Severity; to: Severity }>;
};

/** What the customer changed between the suggestion and the parts they submitted. */
export function comparePanels(suggested: ReadonlyArray<{ panel: string; severity: Severity }>, confirmed: ReadonlyArray<{ panel: string; severity: Severity }>): PanelChanges {
  const s = new Map(suggested.map((p) => [p.panel, p.severity]));
  const c = new Map(confirmed.map((p) => [p.panel, p.severity]));
  return {
    kept: [...c.keys()].filter((k) => s.has(k)),
    added: [...c.keys()].filter((k) => !s.has(k)),
    removed: [...s.keys()].filter((k) => !c.has(k)),
    severityChanged: [...c.entries()].filter(([k, v]) => s.has(k) && s.get(k) !== v).map(([panel, to]) => ({ panel, from: s.get(panel)!, to })),
  };
}

// ------------------------------------------------------------------------------------------------ staging photos

function customer(ctx: Pick<Ctx, 'actor'>): UserActor & { partyId: string } {
  const a = ctx.actor;
  if (a.kind !== 'user' || a.userKind !== 'customer' || !a.partyId) throw new ForbiddenError({ en: 'Only the policyholder can add photos to a new claim.', hi: 'नए क्लेम में फ़ोटो केवल पॉलिसीधारक जोड़ सकते हैं।' });
  return a as UserActor & { partyId: string };
}

const TOO_MANY = { en: 'You have added a lot of photos in the last hour. Fill in the form yourself, or try again later.', hi: 'आपने पिछले एक घंटे में बहुत सारी फ़ोटो जोड़ी हैं। फ़ॉर्म खुद भरें, या थोड़ी देर बाद फिर कोशिश करें।' };

export type StagedPhoto = { id: string; fileName: string; mime: string; read: HealthPhotoRead | null };

/**
 * Holds one photo for a claim that is not submitted yet. `reading` is the OCR result, taken before the transaction
 * opened so a slow read never holds a database connection. Checks size, type and the virus scan, as uploads do.
 */
export async function stagePhoto(ctx: Ctx, input: { purpose: PhotoPurpose; fileName: string; mime: string; bytes: Uint8Array; reading: OcrReading | null }): Promise<StagedPhoto> {
  const actor = customer(ctx);
  if (!input.bytes.length || input.bytes.length > MAX_STAGED_BYTES) throw new DomainError('invalid', { en: 'This file is too large. Use a photo, or a PDF under 1 MB.', hi: 'यह फ़ाइल बहुत बड़ी है। फ़ोटो लें, या 1 MB से छोटी PDF चुनें।' });
  if (!STAGED_MIME[input.purpose].includes(input.mime)) {
    throw new DomainError('invalid', input.purpose === 'health'
      ? { en: 'Use a photo (JPG, PNG or WebP) or a PDF.', hi: 'फ़ोटो (JPG, PNG या WebP) या PDF चुनें।' }
      : { en: 'Use a photo (JPG, PNG or WebP).', hi: 'फ़ोटो (JPG, PNG या WebP) चुनें।' });
  }
  const line = input.purpose === 'health' ? 'health' : 'motor';
  const holds = await ctx.db.maybe('select 1 from insure.policies where party_id = $1 and line = $2 limit 1', [actor.partyId, line]);
  if (!holds) throw new ForbiddenError({ en: 'You have no policy of this kind with us.', hi: 'आपके पास हमारी इस तरह की कोई पॉलिसी नहीं है।' });
  const recent = await ctx.db.one<{ n: number }>(
    "select count(*)::int as n from insure.claim_photo_uploads where user_id = $1 and created_at > $2::timestamptz - interval '1 hour'", [actor.id, ctx.now.toISOString()]);
  if (recent.n >= MAX_PHOTOS_PER_HOUR) throw new DomainError('rate_limited', TOO_MANY, 429);
  // Housekeeping: photos never attached to a claim keep no content after a day.
  await ctx.db.query(
    "update insure.claim_photo_uploads set bytes = null, reading = '{}', read_fields = '{}' where claim_id is null and bytes is not null and expires_at < $1",
    [ctx.now.toISOString()]);

  if (virusScan(input.bytes) !== 'clean') throw new DomainError('infected', { en: 'We could not accept this file. Choose another photo.', hi: 'यह फ़ाइल स्वीकार नहीं की जा सकी। कोई दूसरी फ़ोटो चुनें।' });
  const toggles = await failureToggles(ctx.db);
  const read = input.purpose === 'health' && input.reading ? readHealthPhoto(input.reading, { confidencePenalty: toggles.ocr_low_confidence ? 0.3 : 0 }) : null;
  const sha256 = createHash('sha256').update(input.bytes).digest('hex');
  const row = await ctx.db.one<{ id: string }>(
    `insert into insure.claim_photo_uploads(user_id, purpose, file_name, mime, size_bytes, sha256, bytes, scan_result, reading, read_fields, created_at, expires_at)
     values ($1,$2,$3,$4,$5,$6,$7,'clean',$8,$9,$10,$11) returning id`,
    [actor.id, input.purpose, input.fileName.slice(0, 160) || 'photo', input.mime, input.bytes.length, sha256, Buffer.from(input.bytes),
      JSON.stringify(input.reading ?? {}), JSON.stringify(read ?? {}), ctx.now.toISOString(), new Date(ctx.now.getTime() + STAGED_HOURS * 3600_000).toISOString()]);
  return { id: row.id, fileName: input.fileName, mime: input.mime, read };
}

type StagedRow = {
  id: string; purpose: PhotoPurpose; file_name: string; mime: string; sha256: string; size_bytes: number;
  read_fields: HealthPhotoRead | Record<string, never>; claim_id: string | null; expires_at: Date; has_bytes: boolean;
};

const EXPIRED = { en: 'A photo you added is no longer available. Remove it and add it again.', hi: 'आपकी जोड़ी एक फ़ोटो अब उपलब्ध नहीं है। उसे हटाकर फिर से जोड़ें।' };

/** The customer's own staged photos, still waiting for a claim. Anything else is refused. */
async function ownStaged(db: Db, actor: UserActor, ids: string[], purpose: PhotoPurpose, now: Date, lock = false): Promise<StagedRow[]> {
  if (!ids.length) return [];
  const rows = await db.query<StagedRow>(
    `select id, purpose, file_name, mime, sha256, size_bytes, read_fields, claim_id, expires_at, bytes is not null as has_bytes
       from insure.claim_photo_uploads where id = any($1::uuid[]) and user_id = $2${lock ? ' for update' : ''}`, [ids, actor.id]);
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.map((id) => {
    const row = byId.get(id);
    if (!row || row.purpose !== purpose) throw new ForbiddenError({ en: 'This photo is not one you added.', hi: 'यह फ़ोटो आपकी जोड़ी हुई नहीं है।' });
    if (row.claim_id || !row.has_bytes || new Date(row.expires_at).getTime() <= now.getTime()) throw new DomainError('expired', EXPIRED);
    return row;
  });
}

async function fillThresholds(db: Db): Promise<FillThresholds & { ref: string }> {
  const t = await liveConfig<ClaimThresholds>('threshold', 'claims', db);
  return { general: t.body.confidenceThreshold, amount: t.body.amountConfidenceThreshold, ref: t.ref };
}

export type HealthFillView = {
  photos: Array<{ id: string; fileName: string; mime: string; docTypeGuess: HealthDocType | null; readable: boolean; reason: HealthPhotoRead['reason'] }>;
  slots: Record<HealthFillKey, FillSlot>;
  hospitalPartnerNo: string | null;
};

function readOf(row: StagedRow): HealthPhotoRead {
  const r = row.read_fields as Partial<HealthPhotoRead>;
  return { readable: r.readable ?? false, reason: r.reason ?? 'could_not_read', docTypeGuess: r.docTypeGuess ?? null, values: r.values ?? {}, engine: r.engine ?? '', method: r.method ?? 'none' };
}

async function networkHospitals(db: Db): Promise<Array<{ partnerNo: string; name: string }>> {
  return db.query<{ partnerNo: string; name: string }>("select partner_no as \"partnerNo\", name from insure.partners where empanelment_status = 'active' and type = 'hospital'");
}

/** What the form should show for the customer's health photos: one value per field, or why a field is empty. */
export async function healthFillFor(db: Db, actor: UserActor, ids: string[], now: Date): Promise<HealthFillView> {
  const rows = await ownStaged(db, actor, ids.slice(0, MAX_HEALTH_PHOTOS), 'health', now);
  const thresholds = await fillThresholds(db);
  const slots = mergeHealthFill(rows.map((r) => ({ id: r.id, read: readOf(r) })), thresholds, isoDate(now));
  const hospitalPartnerNo = slots.hospitalName.state === 'filled' ? matchNetworkHospital(slots.hospitalName.value, await networkHospitals(db)) : null;
  return {
    photos: rows.map((r) => { const read = readOf(r); return { id: r.id, fileName: r.file_name, mime: r.mime, docTypeGuess: read.docTypeGuess, readable: read.readable, reason: read.reason }; }),
    slots, hospitalPartnerNo,
  };
}

// ------------------------------------------------------------------------------------------------ motor suggestion

/** Refuses another model call when the customer asked for many in the last hour (each one costs money). */
export async function assertSuggestionAllowance(db: Db, actor: UserActor, now: Date) {
  const recent = await db.one<{ n: number }>(
    "select count(*)::int as n from insure.claim_photo_fills where user_id = $1 and kind = 'motor_damage_suggestion' and created_at > $2::timestamptz - interval '1 hour'",
    [actor.id, now.toISOString()]);
  if (recent.n >= MAX_SUGGESTIONS_PER_HOUR) throw new DomainError('rate_limited', { en: 'You have asked for many suggestions in the last hour. Mark the damaged parts yourself.', hi: 'आपने पिछले एक घंटे में कई सुझाव माँगे हैं। नुकसान वाले हिस्से खुद चुनें।' }, 429);
}

/** The staged damage photos, with their bytes, for the vision call. Read outside any transaction. */
export async function stagedDamageImages(db: Db, actor: UserActor, ids: string[], now: Date): Promise<Array<{ id: string; sha256: string; mime: string; bytes: Uint8Array }>> {
  if (ids.length > MAX_MOTOR_PHOTOS) throw new DomainError('invalid', { en: `Add up to ${MAX_MOTOR_PHOTOS} photos.`, hi: `अधिकतम ${MAX_MOTOR_PHOTOS} फ़ोटो जोड़ें।` });
  const rows = await ownStaged(db, actor, ids, 'motor', now);
  const blobs = await db.query<{ id: string; bytes: Buffer }>('select id, bytes from insure.claim_photo_uploads where id = any($1::uuid[]) and user_id = $2', [ids, actor.id]);
  const byId = new Map(blobs.map((b) => [b.id, b.bytes]));
  return rows.map((r) => ({ id: r.id, sha256: r.sha256, mime: r.mime, bytes: new Uint8Array(byId.get(r.id)!) }));
}

export type DamageSuggestionView =
  | { fillId: string; status: 'suggested'; vehicleVisible: boolean; panels: SuggestedPanel[]; droppedCount: number }
  | { fillId: string; status: 'unavailable' };

/**
 * Records one model answer (or why there is none) with the model, its version, the photos and the raw output, and
 * returns only the validated suggestion. Nothing is applied to a claim here.
 */
export async function recordDamageSuggestion(ctx: Ctx, input: { photos: Array<{ id: string; sha256: string }>; outcome: DamageVisionOutcome; panels: ReadonlyArray<VisionPanel> }): Promise<DamageSuggestionView> {
  const actor = customer(ctx);
  await ownStaged(ctx.db, actor, input.photos.map((p) => p.id), 'motor', ctx.now);
  const o = input.outcome;
  const parsed = o.status === 'ok' ? parseDamageSuggestion(o.raw, input.panels.map((p) => p.key), input.photos.length) : null;
  const ok = parsed?.ok === true ? parsed : null;
  const status: 'suggested' | 'unavailable' = ok ? 'suggested' : 'unavailable';
  const reason = o.status === 'unavailable' ? o.reason : parsed && !parsed.ok ? (parsed.reason === 'amounts' ? 'output_had_amounts' : 'output_invalid') : null;
  const row = await ctx.db.one<{ id: string }>(
    `insert into insure.claim_photo_fills(user_id, kind, engine, model, served_model, status, unavailable_reason, upload_ids, photo_sha256, inputs, raw_output, suggestion, dropped, ms, created_at)
     values ($1,'motor_damage_suggestion',$2,$3,$4,$5,$6,$7::uuid[],$8::text[],$9,$10,$11,$12,$13,$14) returning id`,
    [actor.id, MOTOR_FILL_ENGINE, o.model, o.servedModel ?? null, status, reason, input.photos.map((p) => p.id), input.photos.map((p) => p.sha256),
      JSON.stringify({ promptVersion: o.promptVersion, panelKeys: input.panels.map((p) => p.key), photoCount: input.photos.length, requestId: o.status === 'ok' ? o.requestId : null }),
      o.raw === null || o.raw === undefined ? null : JSON.stringify(o.raw), JSON.stringify(ok?.suggestion ?? {}), JSON.stringify(ok?.dropped ?? []), o.ms, ctx.now.toISOString()]);
  audit(ctx, 'claim.photo_fill.suggested', 'photo_fill', row.id, {
    engine: MOTOR_FILL_ENGINE, model: o.model, servedModel: o.servedModel ?? null, promptVersion: o.promptVersion, status, reason,
    photos: input.photos.map((p) => p.sha256.slice(0, 12)), panels: ok?.suggestion.panels.map((p) => `${p.panel}:${p.severity}`) ?? [], dropped: ok?.dropped.length ?? 0,
  });
  return ok
    ? { fillId: row.id, status: 'suggested', vehicleVisible: ok.suggestion.vehicleVisible, panels: ok.suggestion.panels, droppedCount: ok.dropped.length }
    : { fillId: row.id, status: 'unavailable' };
}

// ------------------------------------------------------------------------------------------------ on submit

export type SubmittedHealth = { admissionDate: string; dischargeDate: string; description: string; claimedPaise: number | null; place: string; hospitalNo: string };
export type SubmittedPanels = Array<{ panel: string; severity: Severity }>;
export type PhotoChoice = { id: string; docType: HealthDocType | 'damage' };

export type PhotoFillPlan = {
  purpose: PhotoPurpose;
  photos: Array<{ id: string; checklistCode: string; label: string | null }>;
  fill:
    | { kind: 'health'; id: string; slots: Record<HealthFillKey, FillSlot>; perPhoto: Array<{ id: string; read: HealthPhotoRead }>; thresholdsRef: string; fromPhoto: string[]; changed: string[]; confirmed: SubmittedHealth; hospitalPartnerNo: string | null }
    | { kind: 'motor'; id: string; status: 'suggested' | 'unavailable'; changes: PanelChanges | null; confirmed: SubmittedPanels; confirmedByCustomer: boolean }
    | null;
  /** Kept in the claim's draft data so screens can say where values came from. */
  draft: Pick<DraftFields, 'panelsSource' | 'photoFill'>;
};

const HEALTH_FIELD_OF: Record<HealthFillKey, string> = {
  hospitalName: 'place', admissionDate: 'incidentDate', dischargeDate: 'dischargeDate', diagnosis: 'description', billTotal: 'claimedPaise',
};

function submittedValue(key: HealthFillKey, s: SubmittedHealth): string {
  switch (key) {
    case 'hospitalName': return s.place;
    case 'admissionDate': return s.admissionDate;
    case 'dischargeDate': return s.dischargeDate;
    case 'diagnosis': return s.description;
    case 'billTotal': return s.claimedPaise ? (s.claimedPaise / 100).toFixed(2) : '';
  }
}

/**
 * Before the claim is created: checks the photos are the customer's own and unused, works out which values came from
 * the photos unchanged and which the customer changed, and decides whether the damaged parts may be described as
 * suggested from the photos. Runs inside the submit transaction.
 */
export async function planPhotoFill(ctx: Ctx, input: {
  purpose: PhotoPurpose; photos: PhotoChoice[]; fillId: string | null; confirmedByCustomer: boolean;
  health?: SubmittedHealth; panels?: SubmittedPanels;
}): Promise<PhotoFillPlan> {
  const actor = customer(ctx);
  const empty: PhotoFillPlan = { purpose: input.purpose, photos: [], fill: null, draft: {} };
  if (!input.photos.length && !input.fillId) return empty;
  const max = input.purpose === 'health' ? MAX_HEALTH_PHOTOS : MAX_MOTOR_PHOTOS;
  if (input.photos.length > max) throw new DomainError('invalid', { en: `Add up to ${max} photos.`, hi: `अधिकतम ${max} फ़ोटो जोड़ें।` });
  if (new Set(input.photos.map((p) => p.id)).size !== input.photos.length) throw new DomainError('invalid', { en: 'The same photo was added twice. Remove one.', hi: 'एक ही फ़ोटो दो बार जोड़ी गई है। एक हटाएँ।' });
  const rows = await ownStaged(ctx.db, actor, input.photos.map((p) => p.id), input.purpose, ctx.now, true);

  if (input.purpose === 'health') {
    const types = input.photos.map((p) => p.docType);
    if (types.some((t) => t === 'damage') || new Set(types).size !== types.length) {
      throw new DomainError('invalid', { en: 'Choose a different document type for each photo. For a bill with several pages, use one PDF.', hi: 'हर फ़ोटो के लिए अलग दस्तावेज़ चुनें। कई पेज वाले बिल के लिए एक PDF इस्तेमाल करें।' });
    }
    const s = input.health!;
    const thresholds = await fillThresholds(ctx.db);
    const perPhoto = rows.map((r) => ({ id: r.id, read: readOf(r) }));
    const slots = mergeHealthFill(perPhoto, thresholds, isoDate(ctx.now));
    const hospitalPartnerNo = slots.hospitalName.state === 'filled' ? matchNetworkHospital(slots.hospitalName.value, await networkHospitals(ctx.db)) : null;
    const fromPhoto: string[] = [];
    const changed: string[] = [];
    for (const key of HEALTH_FILL_KEYS) {
      const slot = slots[key];
      if (slot.state !== 'filled') continue;
      (sameValue(key, slot.value, submittedValue(key, s)) ? fromPhoto : changed).push(HEALTH_FIELD_OF[key]);
    }
    if (hospitalPartnerNo) (s.hospitalNo === hospitalPartnerNo ? fromPhoto : changed).push('hospitalNo');
    const id = randomUUID();
    return {
      purpose: 'health',
      photos: input.photos.map((p) => ({ id: p.id, checklistCode: p.docType, label: null })),
      fill: { kind: 'health', id, slots, perPhoto, thresholdsRef: thresholds.ref, fromPhoto, changed, confirmed: s, hospitalPartnerNo },
      draft: { photoFill: { id, kind: 'health_document_read', fromPhoto, changedByCustomer: changed } },
    };
  }

  // Motor: the first photo is the checklist's "Photos of the damage"; the others are kept beside it, not over it.
  const photos = input.photos.map((p, i) => (i === 0
    ? { id: p.id, checklistCode: 'damage_photos', label: null }
    : { id: p.id, checklistCode: `evidence_damage_photo_${i + 1}`, label: `Photo of the damage ${i + 1} of ${input.photos.length}` }));
  if (!input.fillId) return { purpose: 'motor', photos, fill: null, draft: {} };
  const fill = await ctx.db.maybe<{ id: string; status: 'suggested' | 'unavailable'; upload_ids: string[]; suggestion: Partial<DamageSuggestion>; claim_id: string | null }>(
    "select id, status, upload_ids, suggestion, claim_id from insure.claim_photo_fills where id = $1 and user_id = $2 and kind = 'motor_damage_suggestion' for update",
    [input.fillId, actor.id]);
  if (!fill || fill.claim_id) throw new DomainError('invalid', { en: 'The suggestion from your photos is no longer available. Mark the damaged parts yourself.', hi: 'आपकी फ़ोटो से मिला सुझाव अब उपलब्ध नहीं है। नुकसान वाले हिस्से खुद चुनें।' });
  const submittedIds = new Set(input.photos.map((p) => p.id));
  if (!fill.upload_ids.every((id) => submittedIds.has(id))) {
    throw new DomainError('invalid', { en: 'The suggestion used a photo you removed. Ask for a new suggestion, or mark the parts yourself.', hi: 'सुझाव में वह फ़ोटो इस्तेमाल हुई थी जो आपने हटा दी। नया सुझाव माँगें, या हिस्से खुद चुनें।' });
  }
  const confirmed = input.panels ?? [];
  if (fill.status !== 'suggested') {
    return { purpose: 'motor', photos, fill: { kind: 'motor', id: fill.id, status: fill.status, changes: null, confirmed, confirmedByCustomer: false }, draft: { panelsSource: 'customer' } };
  }
  const suggestedPanels = fill.suggestion.panels ?? [];
  if (suggestedPanels.length && !input.confirmedByCustomer) {
    throw new DomainError('confirm', { en: 'Tick the box to confirm you checked the damaged parts.', hi: 'पुष्टि करने के लिए बॉक्स पर टिक करें कि आपने नुकसान वाले हिस्से जाँच लिए हैं।' });
  }
  const changes = comparePanels(suggestedPanels, confirmed);
  // "Suggested from your photos" is true only for parts that came from the suggestion, were confirmed and kept.
  const fromPhotos = input.confirmedByCustomer && changes.kept.length > 0;
  const changedAny = changes.added.length + changes.removed.length + changes.severityChanged.length > 0;
  return {
    purpose: 'motor', photos,
    fill: { kind: 'motor', id: fill.id, status: 'suggested', changes, confirmed, confirmedByCustomer: input.confirmedByCustomer },
    draft: {
      panelsSource: fromPhotos ? 'photo_suggestion' : 'customer',
      photoFill: { id: fill.id, kind: 'motor_damage_suggestion', confirmedByCustomer: input.confirmedByCustomer, changedByCustomer: changedAny, keptFromSuggestion: changes.kept },
    },
  };
}

/**
 * After the claim is registered: attaches each photo through the documents page's upload path and stores the fill
 * record with the document ids and what the customer confirmed. Returns the new document ids.
 */
export async function completePhotoFill(ctx: Ctx, claim: Pick<ClaimRow, 'id' | 'claim_no' | 'line' | 'claim_type' | 'catastrophe_event_id'>, plan: PhotoFillPlan): Promise<{ documentIds: string[]; attachedClean: number }> {
  const actor = customer(ctx);
  const documentIds: string[] = [];
  let attachedClean = 0;
  if (plan.photos.length) {
    const codes = new Set((await checklistFor(ctx, claim)).map((c) => c.code));
    const rows = await ctx.db.query<{ id: string; file_name: string; mime: string; bytes: Buffer; reading: OcrReading | Record<string, never> }>(
      'select id, file_name, mime, bytes, reading from insure.claim_photo_uploads where id = any($1::uuid[]) and user_id = $2 and claim_id is null and bytes is not null',
      [plan.photos.map((p) => p.id), actor.id]);
    const byId = new Map(rows.map((r) => [r.id, r]));
    for (const photo of plan.photos) {
      const row = byId.get(photo.id);
      if (!row) throw new DomainError('expired', EXPIRED);
      // A checklist item an administrator has since removed still keeps the photo, as another document.
      const code = codes.has(photo.checklistCode) || photo.checklistCode.startsWith('evidence') ? photo.checklistCode : 'other';
      const reading = (row.reading as OcrReading).lines ? (row.reading as OcrReading) : undefined;
      const receipt = await uploadDocument(ctx, {
        claimId: claim.id, checklistCode: code, fileName: row.file_name, mime: row.mime, bytes: new Uint8Array(row.bytes),
        source: 'upload', captureMeta: { via: 'claim_form_photo', stagedPhotoId: row.id, shrunkOnDevice: row.mime !== 'application/pdf' }, reading,
      });
      if (photo.label && code.startsWith('evidence')) await ctx.db.query('update insure.claim_documents set doc_type = $2 where id = $1', [receipt.documentId, photo.label]);
      if (receipt.state !== 'rejected_infected') attachedClean += 1;
      documentIds.push(receipt.documentId);
      await ctx.db.query("update insure.claim_photo_uploads set claim_id = $2, document_id = $3, attached_at = $4, bytes = null, reading = '{}' where id = $1",
        [row.id, claim.id, receipt.documentId, ctx.now.toISOString()]);
    }
  }

  const fill = plan.fill;
  if (fill?.kind === 'health') {
    const sha = await ctx.db.query<{ id: string; sha256: string }>('select id, sha256 from insure.claim_photo_uploads where id = any($1::uuid[])', [fill.perPhoto.map((p) => p.id)]);
    const shaOf = new Map(sha.map((r) => [r.id, r.sha256]));
    await ctx.db.query(
      `insert into insure.claim_photo_fills(id, user_id, kind, engine, model, served_model, status, upload_ids, photo_sha256, inputs, raw_output, suggestion, dropped, created_at,
          claim_id, document_ids, confirmed, changes, confirmed_at)
       values ($1,$2,'health_document_read',$3,null,null,'suggested',$4::uuid[],$5::text[],$6,$7,$8,'[]',$9,$10,$11::uuid[],$12,$13,$9)`,
      [fill.id, actor.id, HEALTH_FILL_ENGINE, fill.perPhoto.map((p) => p.id), fill.perPhoto.map((p) => shaOf.get(p.id) ?? ''),
        JSON.stringify({ thresholds: fill.thresholdsRef, readers: fill.perPhoto.map((p) => ({ uploadId: p.id, engine: p.read.engine, method: p.read.method })), docTypes: plan.photos.map((p) => ({ uploadId: p.id, docType: p.checklistCode })) }),
        JSON.stringify(fill.perPhoto.map((p) => ({ uploadId: p.id, readable: p.read.readable, reason: p.read.reason, values: p.read.values }))),
        JSON.stringify({ slots: fill.slots, hospitalPartnerNo: fill.hospitalPartnerNo }), ctx.now.toISOString(), claim.id, documentIds,
        JSON.stringify(fill.confirmed), JSON.stringify({ fromPhoto: fill.fromPhoto, changedByCustomer: fill.changed })]);
    audit(ctx, 'claim.photo_fill.confirmed', 'claim', claim.claim_no, { fillId: fill.id, engine: HEALTH_FILL_ENGINE, thresholds: fill.thresholdsRef, fromPhoto: fill.fromPhoto, changedByCustomer: fill.changed, documentIds });
  } else if (fill?.kind === 'motor') {
    await ctx.db.query(
      'update insure.claim_photo_fills set claim_id = $2, document_ids = $3::uuid[], confirmed = $4, changes = $5, confirmed_at = $6 where id = $1 and claim_id is null',
      [fill.id, claim.id, documentIds, JSON.stringify({ panels: fill.confirmed, confirmedByCustomer: fill.confirmedByCustomer }), fill.changes ? JSON.stringify(fill.changes) : null, ctx.now.toISOString()]);
    audit(ctx, 'claim.photo_fill.confirmed', 'claim', claim.claim_no, {
      fillId: fill.id, engine: MOTOR_FILL_ENGINE, status: fill.status, confirmedByCustomer: fill.confirmedByCustomer, changes: fill.changes, documentIds,
    });
  }
  return { documentIds, attachedClean };
}
