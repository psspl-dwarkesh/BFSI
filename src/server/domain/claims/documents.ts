// CLM-02 automated document intake (§6.2): capture once, scan, hash receipt, classify, extract with per-field
// confidence, route by confidence; versioned, never overwritten; forensic duplicate-photo check feeds fraud.

import { createHash } from 'node:crypto';
import type { Ctx } from '../../db.ts';
import { DomainError, ForbiddenError, audit, emit } from '../../db.ts';
import { hasRole } from '../../core/types.ts';
import { extractDocument, failureToggles, perceptualHash, virusScan } from '../../adapters/index.ts';
import { liveConfig, type ClaimThresholds } from '../../config.ts';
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
  throw new ForbiddenError('You cannot add documents to this claim');
}

export async function uploadDocument(ctx: Ctx, input: {
  claimId: string; checklistCode: string; fileName: string; mime: string; bytes: Uint8Array;
  source?: string; captureMeta?: Record<string, unknown>; handwritten?: boolean; investigationId?: string | null;
}) {
  const claim = await loadClaim(ctx, input.claimId);
  await assertCanUpload(ctx, claim);
  if (['closed', 'withdrawn', 'rejected'].includes(claim.status) && !['closed_awaiting_documents'].includes(claim.status)) {
    // Closed-awaiting-documents claims accept uploads and reopen automatically (§6.3).
    throw new DomainError('state', 'This claim is closed. Ask us to reopen it if you have new information.');
  }
  if (!input.bytes.length || input.bytes.length > MAX_UPLOAD_BYTES) throw new DomainError('invalid', 'Files must be under 5 MB');
  if (!ALLOWED_MIME.includes(input.mime)) throw new DomainError('invalid', 'Upload a photo (JPG, PNG, WebP), a PDF or a text file');
  const checklist = await checklistFor(ctx, claim);
  const item = checklist.find((c) => c.code === input.checklistCode) ?? (input.checklistCode === 'other' || input.checklistCode.startsWith('evidence') ? null : undefined);
  if (item === undefined) throw new DomainError('invalid', 'Unknown document type for this claim');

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
  const known = await knownValues(ctx, claim, input.checklistCode);
  const extraction = scan === 'clean' && input.mime !== 'text/plain'
    ? extractDocument({ docType: input.checklistCode, sha256, fileName: input.fileName, known, lowConfidence: Boolean(toggles.ocr_low_confidence), handwritten: input.handwritten })
    : scan === 'clean' ? extractDocument({ docType: input.checklistCode, sha256, fileName: input.fileName, known, lowConfidence: false }) : null;
  const minConfidence = extraction?.fields.length ? Math.min(...extraction.fields.map((f) => f.confidence)) : 1;
  const state = scan === 'infected' ? 'rejected_infected' : minConfidence < 0.6 ? 'unreadable' : 'readable';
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
  audit(ctx, 'document.received', 'claim', claim.claim_no, { documentId: doc.id, checklist: input.checklistCode, sha256, version, scan, state });
  emit(ctx, 'claim.document.received', { claimId: claim.id, recordRef: claim.claim_no, partyId: claim.party_id, partnerIds: [claim.hospital_id, claim.garage_id] },
    { documentId: doc.id, checklist: input.checklistCode, state, sha256: sha256.slice(0, 12) });
  if (extraction) emit(ctx, 'claim.document.extracted', { claimId: claim.id, recordRef: claim.claim_no }, { documentId: doc.id, minConfidence, threshold: thresholds.body.confidenceThreshold });
  return { documentId: doc.id, sha256, version, state, receivedAt: ctx.now.toISOString(), forensic };
}

async function knownValues(ctx: Ctx, claim: ClaimRow, code: string): Promise<Record<string, string>> {
  const info = await ctx.db.maybe<{ party_name: string; member_name: string | null; dob: string | null; risk: Record<string, string>; hospital: string | null; garage: string | null }>(
    `select py.name as party_name, m.name as member_name, m.dob::text, p.risk, h.name as hospital, g.name as garage
       from insure.claims c join insure.policies p on p.id = c.policy_id join insure.parties py on py.id = p.party_id
       left join insure.insured_members m on m.id = c.member_id left join insure.partners h on h.id = c.hospital_id left join insure.partners g on g.id = c.garage_id
      where c.id = $1`, [claim.id]);
  const draft = claim.draft_data as Record<string, string>;
  const name = info?.member_name ?? info?.party_name ?? '';
  const total = claim.claimed_paise ? (claim.claimed_paise / 100).toFixed(2) : '';
  // pg returns timestamptz as a Date (ClaimRow types it as string): take the calendar day in India either way.
  const incidentDay = claim.incident_at ? new Date(claim.incident_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) : '';
  const base: Record<string, string> = {
    patient_name: name, name, holder: info?.party_name ?? '', owner: info?.party_name ?? '', dob: info?.dob ?? '',
    admission_date: draft.admissionDate || incidentDay, discharge_date: draft.dischargeDate ?? '',
    diagnosis: draft.diagnosis ?? '', reg_no: info?.risk?.regNo ?? draft.vehicleRegNo ?? '', garage: info?.garage ?? '',
    total, amount: total, bill_date: incidentDay, treating_doctor: 'Dr. (as printed)', panels: (draft.panels as unknown as Array<{ panel: string }> | undefined)?.map((p) => p.panel).join(', ') ?? '',
  };
  if (code === 'final_invoice') base.irn = 'IRN verified against e-invoice portal (mock)';
  return base;
}

/** Processor confirms or corrects an extracted field; corrections are stored for retraining (§6.2). */
export async function confirmField(ctx: Ctx, documentId: string, fieldKey: string, value: string) {
  const doc = await ctx.db.one<{ claim_id: string; extraction: { fields?: Array<{ key: string; value: string; confidence: number; corrected?: boolean; original?: string }> } }>(
    'select claim_id, extraction from insure.claim_documents where id = $1', [documentId]);
  const fields = doc.extraction.fields ?? [];
  const field = fields.find((f) => f.key === fieldKey);
  if (!field) throw new DomainError('invalid', 'Unknown field');
  const corrected = field.value !== value;
  const next = { ...doc.extraction, fields: fields.map((f) => (f.key === fieldKey ? { ...f, original: corrected ? f.value : f.original, value, confidence: 1, corrected: corrected || f.corrected, confirmedBy: ctx.actor.id } : f)) };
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
