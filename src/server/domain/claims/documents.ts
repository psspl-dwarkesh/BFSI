// CLM-02 automated document intake (§6.2): capture once, scan, hash receipt, read the text (open-source OCR), find the
// fields with a confidence each, check them against the claim (CLM-03), route by confidence; versioned, never
// overwritten; forensic duplicate-photo check feeds fraud.

import { createHash } from 'node:crypto';
import type { Ctx } from '../../db.ts';
import { DomainError, ForbiddenError, audit, emit } from '../../db.ts';
import { hasRole } from '../../core/types.ts';
import { failureToggles, perceptualHash, virusScan } from '../../adapters/index.ts';
import { readDocument } from '../../adapters/ocr.ts';
import { minFieldConfidence, readFields, type OcrReading } from '../../engines/doc-reading.ts';
import { liveConfig, type ClaimThresholds } from '../../config.ts';
import { isoDate } from '../../clock.ts';
import { checklistFor } from './intake.ts';
import { loadClaim, type ClaimRow } from './common.ts';

export const MAX_UPLOAD_BYTES = 5_500_000;
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain'];

function sourceForActor(ctx: Ctx, requested?: string): string {
  if (ctx.actor.kind !== 'user') return requested ?? 'upload';
  if (hasRole(ctx.actor, 'hospital_desk', 'tpa')) return 'hospital';
  if (hasRole(ctx.actor, 'garage')) return 'garage';
  if (hasRole(ctx.actor, 'surveyor')) return 'surveyor';
  if (hasRole(ctx.actor, 'investigator')) return 'investigator';
  return requested === 'camera' ? 'camera' : 'upload';
}

async function assertCanUpload(ctx: Ctx, claim: ClaimRow) {
  const a = ctx.actor;
  if (a.kind !== 'user') return;
  if (hasRole(a, 'policyholder') && a.partyId === claim.party_id) return;
  if (hasRole(a, 'member_delegate', 'nominee', 'contact_centre', 'claims_processor', 'senior_processor', 'medical_officer', 'motor_assessor', 'fraud_investigator')) return;
  if (hasRole(a, 'hospital_desk', 'tpa') && a.partnerId === claim.hospital_id) return;
  if (hasRole(a, 'garage') && a.partnerId === claim.garage_id) return;
  if (hasRole(a, 'surveyor', 'investigator')) return;
  throw new ForbiddenError({ en: 'You cannot add documents to this claim', hi: 'आप इस क्लेम में दस्तावेज़ नहीं जोड़ सकते।' });
}

/**
 * Stores one upload and reads it. Pass `reading` when the caller already ran OCR outside the transaction (the upload
 * action does, so a slow read never holds a database connection); otherwise the file is read here.
 */
export async function uploadDocument(ctx: Ctx, input: {
  claimId: string; checklistCode: string; fileName: string; mime: string; bytes: Uint8Array;
  source?: string; captureMeta?: Record<string, unknown>; investigationId?: string | null; reading?: OcrReading;
}) {
  const claim = await loadClaim(ctx, input.claimId);
  await assertCanUpload(ctx, claim);
  if (['closed', 'withdrawn', 'rejected'].includes(claim.status) && !['closed_awaiting_documents'].includes(claim.status)) {
    // Closed-awaiting-documents claims accept uploads and reopen automatically (§6.3).
    throw new DomainError('state', { en: 'This claim is closed. Ask us to reopen it if you have new information.', hi: 'यह क्लेम बंद हो चुका है। आपके पास नई जानकारी हो तो हमसे इसे फिर से खोलने को कहें।' });
  }
  if (!input.bytes.length || input.bytes.length > MAX_UPLOAD_BYTES) throw new DomainError('invalid', { en: 'Files must be under 5 MB', hi: 'फ़ाइल 5 MB से छोटी होनी चाहिए।' });
  if (!ALLOWED_MIME.includes(input.mime)) throw new DomainError('invalid', { en: 'Upload a photo (JPG, PNG, WebP), a PDF or a text file', hi: 'फ़ोटो (JPG, PNG, WebP), PDF या टेक्स्ट फ़ाइल अपलोड करें।' });
  const checklist = await checklistFor(ctx, claim);
  const item = checklist.find((c) => c.code === input.checklistCode) ?? (input.checklistCode === 'other' || input.checklistCode.startsWith('evidence') ? null : undefined);
  if (item === undefined) throw new DomainError('invalid', { en: 'Unknown document type for this claim', hi: 'इस क्लेम के लिए यह दस्तावेज़ का प्रकार मान्य नहीं है।' });

  const sha256 = createHash('sha256').update(input.bytes).digest('hex');
  const scan = virusScan(input.bytes);
  await ctx.db.query(
    `insert into insure.document_blobs(sha256, bytes, mime, size_bytes) values ($1,$2,$3,$4) on conflict (sha256) do nothing`,
    [sha256, Buffer.from(input.bytes), input.mime, input.bytes.length],
  );
  const prior = await ctx.db.maybe<{ version: number; id: string }>(
    'select version, id from insure.claim_documents where claim_id = $1 and checklist_code = $2 order by version desc limit 1', [claim.id, input.checklistCode]);
  const version = (prior?.version ?? 0) + 1;
  const toggles = await failureToggles(ctx.db);
  const thresholds = await liveConfig<ClaimThresholds>('threshold', 'claims', ctx.db);
  const known = await knownValues(ctx, claim);
  const reading = scan === 'clean' ? input.reading ?? await readDocument(input.bytes, input.mime) : null;
  const extraction = reading ? readFields(input.checklistCode, reading, known, { confidencePenalty: toggles.ocr_low_confidence ? 0.3 : 0 }) : null;
  const minConfidence = minFieldConfidence(extraction) ?? 1;
  const state = scan === 'infected' ? 'rejected_infected' : extraction?.quality.readable ? 'readable' : 'unreadable';
  const phash = input.mime.startsWith('image/') ? perceptualHash(sha256) : null;
  const trust = input.source === 'camera' || input.captureMeta?.live ? 'live_capture' : input.mime.startsWith('image/') && input.captureMeta?.gallery ? 'gallery' : 'standard';

  // Forensic duplicate-photo check across other claims (§6.7, §19.4).
  const forensic: Array<{ code: string; text: string; otherClaimNo?: string }> = [];
  if (phash) {
    const dup = await ctx.db.maybe<{ claim_no: string; claim_id: string }>(
      `select c.claim_no, c.id as claim_id from insure.claim_documents d join insure.claims c on c.id = d.claim_id
        where d.perceptual_hash = $1 and d.claim_id <> $2 limit 1`, [phash, claim.id]);
    if (dup) forensic.push({ code: 'duplicate_photo', text: `The same image is on claim ${dup.claim_no}`, otherClaimNo: dup.claim_no });
  }
  if (input.captureMeta?.edited) forensic.push({ code: 'metadata_altered', text: 'Image metadata shows editing software' });

  const doc = await ctx.db.one<{ id: string }>(
    `insert into insure.claim_documents(claim_id, checklist_code, doc_type, version, file_name, mime, size_bytes, sha256, uploaded_by, uploaded_at,
        source, trust, capture_meta, scan_result, state, extraction, forensic_flags, perceptual_hash, investigation_id)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) returning id`,
    [claim.id, input.checklistCode, item?.label.en ?? input.checklistCode, version, input.fileName.slice(0, 160), input.mime, input.bytes.length, sha256,
      ctx.actor.id, ctx.now.toISOString(), sourceForActor(ctx, input.source), trust, JSON.stringify(input.captureMeta ?? {}), scan, state,
      JSON.stringify(extraction ?? {}), JSON.stringify(forensic), phash, input.investigationId ?? null],
  );
  if (prior) await ctx.db.query("update insure.claim_documents set state = 'superseded' where id = $1", [prior.id]);
  audit(ctx, 'document.received', 'claim', claim.claim_no, {
    documentId: doc.id, checklist: input.checklistCode, sha256, version, scan, state,
    read: extraction ? { engine: extraction.engine, method: extraction.method, ms: extraction.ms, found: extraction.fields.filter((f) => f.found).map((f) => f.key), differs: extraction.checks.filter((c) => c.result === 'differs').map((c) => c.key) } : null,
  });
  emit(ctx, 'claim.document.received', { claimId: claim.id, recordRef: claim.claim_no, partyId: claim.party_id, partnerIds: [claim.hospital_id, claim.garage_id] },
    { documentId: doc.id, checklist: input.checklistCode, state, sha256: sha256.slice(0, 12) });
  if (extraction) emit(ctx, 'claim.document.extracted', { claimId: claim.id, recordRef: claim.claim_no }, { documentId: doc.id, minConfidence, threshold: thresholds.body.confidenceThreshold });
  return { documentId: doc.id, sha256, version, state, receivedAt: ctx.now.toISOString(), forensic };
}

/** What the claim already says, for comparison with what the document shows (§6.3). Never copied into a field. */
async function knownValues(ctx: Ctx, claim: ClaimRow): Promise<Record<string, string>> {
  const info = await ctx.db.maybe<{ party_name: string; member_name: string | null; dob: string | null; risk: Record<string, string> }>(
    `select py.name as party_name, m.name as member_name, m.dob::text, p.risk
       from insure.claims c join insure.policies p on p.id = c.policy_id join insure.parties py on py.id = p.party_id
       left join insure.insured_members m on m.id = c.member_id
      where c.id = $1`, [claim.id]);
  const draft = claim.draft_data as Record<string, string>;
  const known: Record<string, string> = {
    patient_name: info?.member_name ?? info?.party_name ?? '',
    name: info?.member_name ?? info?.party_name ?? '',
    holder: info?.party_name ?? '',
    owner: info?.party_name ?? '',
    dob: info?.dob ?? '',
    // pg returns timestamptz as a Date whatever ClaimRow says; take the IST calendar day either way.
    admission_date: draft.admissionDate ?? (claim.line === 'health' && claim.incident_at ? isoDate(new Date(claim.incident_at)) : ''),
    discharge_date: draft.dischargeDate ?? '',
    reg_no: info?.risk?.regNo ?? draft.vehicleRegNo ?? '',
    total: claim.claimed_paise ? (claim.claimed_paise / 100).toFixed(2) : '',
  };
  return Object.fromEntries(Object.entries(known).filter(([, v]) => v));
}

const FIELD_CONFIRMERS = ['claims_processor', 'senior_processor', 'medical_officer', 'motor_assessor', 'claims_manager'] as const;

/** A staff member confirms or corrects one read field on a document of this claim. */
export async function confirmClaimDocumentField(ctx: Ctx, claimId: string, documentId: string, fieldKey: string, value: string) {
  if (ctx.actor.kind !== 'user' || !hasRole(ctx.actor, ...FIELD_CONFIRMERS)) throw new ForbiddenError('Only claims staff can confirm document fields');
  const doc = await ctx.db.maybe<{ claim_id: string; state: string }>('select claim_id, state from insure.claim_documents where id = $1', [documentId]);
  if (!doc || doc.claim_id !== claimId) throw new DomainError('invalid', 'This document is not on this claim');
  if (['superseded', 'rejected_infected'].includes(doc.state)) throw new DomainError('state', 'Only a current document can be confirmed');
  await confirmField(ctx, documentId, fieldKey, value);
}

/** Processor confirms or corrects an extracted field; corrections are stored for retraining (§6.2). */
export async function confirmField(ctx: Ctx, documentId: string, fieldKey: string, value: string) {
  const doc = await ctx.db.one<{ claim_id: string; extraction: { fields?: Array<{ key: string; value: string; confidence: number; corrected?: boolean; original?: string }>; checks?: Array<{ key: string }> } }>(
    'select claim_id, extraction from insure.claim_documents where id = $1', [documentId]);
  const fields = doc.extraction.fields ?? [];
  const field = fields.find((f) => f.key === fieldKey);
  if (!field) throw new DomainError('invalid', 'Unknown field');
  const corrected = field.value !== value;
  const at = ctx.now.toISOString();
  const next = {
    ...doc.extraction,
    fields: fields.map((f) => (f.key === fieldKey ? { ...f, original: corrected ? f.value : f.original, value, confidence: 1, found: true, corrected: corrected || f.corrected, confirmedBy: ctx.actor.id } : f)),
    // A person has now looked at this field, so a difference from the claim no longer holds the claim on its own.
    checks: (doc.extraction.checks ?? []).map((c) => (c.key === fieldKey ? { ...c, reviewedBy: ctx.actor.id, reviewedAt: at } : c)),
  };
  await ctx.db.query('update insure.claim_documents set extraction = $2 where id = $1', [documentId, JSON.stringify(next)]);
  audit(ctx, corrected ? 'document.field.corrected' : 'document.field.confirmed', 'document', documentId, { field: fieldKey, from: field.value, to: value });
}

export async function verifyDocument(ctx: Ctx, documentId: string) {
  const doc = await ctx.db.one<{ claim_id: string; state: string }>('select claim_id, state from insure.claim_documents where id = $1', [documentId]);
  if (!['readable', 'received'].includes(doc.state)) throw new DomainError('state', 'Only a readable current document can be verified');
  await ctx.db.query("update insure.claim_documents set state = 'verified', verified_by = $2, verified_at = $3 where id = $1", [documentId, ctx.actor.id, ctx.now.toISOString()]);
  const claim = await loadClaim(ctx, doc.claim_id);
  audit(ctx, 'document.verified', 'claim', claim.claim_no, { documentId });
  emit(ctx, 'claim.document.verified', { claimId: claim.id, recordRef: claim.claim_no, partyId: claim.party_id }, { documentId });
}

/** Checklist status: which mandatory items the customer/partner still owes (never items the insurer holds). */
export async function checklistStatus(ctx: Pick<Ctx, 'db'>, claim: ClaimRow) {
  const items = await checklistFor(ctx, claim);
  const docs = await ctx.db.query<{ checklist_code: string; state: string; version: number; extraction: { fields?: Array<{ confidence: number }> } }>(
    "select checklist_code, state, version, extraction from insure.claim_documents where claim_id = $1 and state <> 'superseded'", [claim.id]);
  return items.map((item) => {
    const doc = docs.find((d) => d.checklist_code === item.code);
    const state = item.heldOnFile ? 'on_file' : doc ? doc.state : 'missing';
    return { ...item, state, minConfidence: doc?.extraction?.fields?.length ? Math.min(...doc.extraction.fields.map((f) => f.confidence)) : null };
  });
}

export async function missingMandatory(ctx: Pick<Ctx, 'db'>, claim: ClaimRow) {
  const status = await checklistStatus(ctx, claim);
  return status.filter((s) => s.mandatory && !s.heldOnFile && ['missing', 'unreadable', 'rejected_infected'].includes(s.state));
}
