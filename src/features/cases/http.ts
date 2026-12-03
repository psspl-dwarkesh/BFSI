import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { getSupabaseConfig } from '@/lib/supabase/config';

export const workspaceSlug = z.string().regex(/^[a-z0-9][a-z0-9-]{0,62}$/);
export const caseRef = z.string().regex(/^LC-[1-9][0-9]{0,18}$/);
const stage = z.enum(['draft', 'review_ready', 'in_review', 'needs_evidence', 'decision_ready', 'approved', 'declined']);
const evidenceSlot = z.enum(['registration', 'inventory']);
const commandName = z.enum(['createCase', 'saveDraft', 'submitIntake', 'claimCase', 'addEvidence', 'requestEvidence', 'verifyEvidence', 'resubmitEvidence', 'saveAssessmentDraft', 'submitAssessment', 'claimDecision', 'returnForReassessment', 'recordDecision']);
const reviewReason = z.enum(['evidence_reviewed', 'insufficient_evidence', 'request_outside_sample_policy', 'review_outcome']);
const reviewFields = z.object({ outcome: z.enum(['approve', 'decline']), reason: reviewReason, rationale: z.string().trim().min(20).max(2000) });
const key = z.string().regex(/^[A-Za-z0-9_-]{16,100}$/);
const cursor = z.object({
  updatedAt: z.iso.datetime({ offset: true }),
  caseRef,
  stage: stage.nullable(),
  search: z.string().max(100).default(''),
});
const draft = z.strictObject({
  applicantName: z.string().trim().min(2).max(120).nullish(),
  amountMinor: z.string().regex(/^([1-9][0-9]{0,8}|1000000000)$/).nullish(),
  purpose: z.string().trim().min(10).max(1000).nullish(),
});
const version = z.number().int().min(1).max(2147483647);
const command = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('saveDraft'), expectedVersion: version, payload: draft }),
  z.strictObject({ type: z.literal('submitIntake'), expectedVersion: version, payload: z.strictObject({}) }),
  z.strictObject({ type: z.literal('claimCase'), expectedVersion: version, payload: z.strictObject({}) }),
  z.strictObject({ type: z.literal('addEvidence'), expectedVersion: version, payload: z.strictObject({
    slot: evidenceSlot, title: z.string().trim().min(2).max(120), content: z.string().trim().min(20).max(4000),
  }) }),
  z.strictObject({ type: z.literal('requestEvidence'), expectedVersion: version, payload: z.strictObject({
    slot: evidenceSlot, reason: z.string().trim().min(20).max(2000),
  }) }),
  z.strictObject({ type: z.literal('verifyEvidence'), expectedVersion: version, payload: z.strictObject({ evidenceId: z.uuid() }) }),
  z.strictObject({ type: z.literal('resubmitEvidence'), expectedVersion: version, payload: z.strictObject({}) }),
  z.strictObject({ type: z.literal('saveAssessmentDraft'), expectedVersion: version, payload: reviewFields.strict() }),
  z.strictObject({ type: z.literal('submitAssessment'), expectedVersion: version, payload: z.strictObject({}) }),
  z.strictObject({ type: z.literal('claimDecision'), expectedVersion: version, payload: z.strictObject({}) }),
  z.strictObject({ type: z.literal('returnForReassessment'), expectedVersion: version, payload: z.strictObject({ rationale: z.string().trim().min(20).max(2000) }) }),
  z.strictObject({ type: z.literal('recordDecision'), expectedVersion: version, payload: z.strictObject({ outcome: z.enum(['approved', 'declined']), reason: reviewReason, rationale: z.string().trim().min(20).max(2000) }) }),
]);
const summary = z.object({
  caseRef,
  applicantName: z.string().nullable(),
  amountMinor: z.string().nullable(),
  currency: z.literal('INR'),
  stage,
  version,
  updatedAt: z.iso.datetime({ offset: true }),
  dueAt: z.iso.datetime({ offset: true }).nullable(),
});
const detail = summary.extend({
  purpose: z.string().nullable(),
  productCode: z.literal('working_capital'),
  actions: commandName.array(),
  assessmentDraft: reviewFields.nullable(),
  assessment: reviewFields.extend({ revision: version, createdAt: z.iso.datetime({ offset: true }), evidence: z.object({
    id: z.uuid(), slot: evidenceSlot, title: z.string(), revision: version, verifiedAt: z.iso.datetime({ offset: true }).nullable(),
  }).array() }).nullable(),
  decision: z.object({ outcome: z.enum(['approved', 'declined']), reason: reviewReason, rationale: z.string(), createdAt: z.iso.datetime({ offset: true }) }).nullable(),
  evidence: z.object({
    id: z.uuid(), slot: evidenceSlot, revision: version, title: z.string(), content: z.string(),
    createdAt: z.iso.datetime({ offset: true }), verifiedAt: z.iso.datetime({ offset: true }).nullable(),
  }).array(),
  evidenceRequest: z.object({ slot: evidenceSlot, reason: z.string(), createdAt: z.iso.datetime({ offset: true }) }).nullable(),
  activity: z.object({
    id: z.uuid(), version, action: commandName,
    stage, createdAt: z.iso.datetime({ offset: true }), performedByViewer: z.boolean(), note: z.string().nullable(),
  }).array(),
});
const written = z.object({ caseRef, version, stage, action: z.string(), eventId: z.uuid() });
export type CaseSummary = z.infer<typeof summary>;
export type CaseDetail = z.infer<typeof detail>;

const noStore = { 'Cache-Control': 'private, no-store' };
const maxBodyBytes = 16 * 1024;

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: noStore });
}

function failure(status: number, code: string, message: string, fieldErrors?: Record<string, string[]>) {
  return json({ error: { code, message, requestId: crypto.randomUUID(), ...(fieldErrors && { fieldErrors }) } }, status);
}

export function notFound() {
  return failure(404, 'not_found', 'Workspace or case not found.');
}

function unavailable() {
  return failure(503, 'dependency_unavailable', 'The workspace is temporarily unavailable.');
}

function requiredSession() {
  return failure(401, 'authentication_required', 'A valid sign-in is required.');
}

async function authenticated(request: Request) {
  const bearer = /^Bearer ([A-Za-z0-9._-]+)$/i.exec(request.headers.get('authorization') ?? '');
  if (!bearer) return requiredSession();

  const config = getSupabaseConfig();
  if (!config) return unavailable();
  const { url, publishableKey } = config;

  try {
    const token = bearer[1];
    const db = createClient(url, publishableKey, {
      accessToken: async () => token,
    });
    const verifier = createClient(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await verifier.auth.getUser(token);
    if (error && (!error.status || error.status >= 500)) return unavailable();
    if (error?.status === 429) return failure(429, 'rate_limited', 'Too many requests. Try again shortly.');
    if (error || !data.user) return requiredSession();
    return db;
  } catch {
    return unavailable();
  }
}

function databaseFailure(error: { code: string; message: string }) {
  switch (error.code) {
    case 'PT404': return notFound();
    case 'PT403': return failure(403, 'forbidden', error.message);
    case 'PT409': return failure(409, 'conflict', error.message);
    case 'PT422': return failure(422, 'invalid_input', error.message);
    default: return unavailable();
  }
}

async function readJson(request: Request): Promise<unknown> {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return failure(415, 'unsupported_media_type', 'Send a JSON request body.');
  }

  const reader = request.body?.getReader();
  if (!reader) return failure(400, 'invalid_json', 'Send a valid JSON object.');
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let length = 0;
    let body = '';
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      length += chunk.value.byteLength;
      if (length > maxBodyBytes) {
        await reader.cancel();
        return failure(413, 'request_too_large', 'The JSON request exceeds 16 KiB.');
      }
      body += decoder.decode(chunk.value, { stream: true });
    }
    return JSON.parse(body + decoder.decode());
  } catch {
    return failure(400, 'invalid_json', 'Send a valid JSON object.');
  } finally {
    reader.releaseLock();
  }
}

export async function listCases(request: Request, slug: string) {
  const db = await authenticated(request);
  if (db instanceof Response) return db;
  const result = await queryCases(db, slug, new URL(request.url).searchParams);
  return result instanceof Response ? result : json(result);
}

export async function queryCases(db: SupabaseClient, slug: string, params: URLSearchParams) {
  const limitText = params.get('limit') ?? '25';
  const limit = Number(limitText);
  const requestedStage = stage.nullable().safeParse(params.get('stage'));
  const search = (params.get('q') ?? '').trim();
  if (!requestedStage.success || search.length > 100 || !/^[1-9][0-9]{0,2}$/.test(limitText) || limit > 100) {
    return failure(422, 'invalid_input', 'Use a valid stage and a limit from 1 to 100.');
  }

  let after: z.infer<typeof cursor> | undefined;
  const token = params.get('cursor');
  if (token !== null) {
    try {
      if (token.length > 256 || !/^[A-Za-z0-9_-]+$/.test(token)) throw new Error();
      after = cursor.parse(JSON.parse(Buffer.from(token, 'base64url').toString('utf8')));
      if (after.stage !== requestedStage.data || after.search !== search) throw new Error();
    } catch {
      return failure(422, 'invalid_cursor', 'Reload the queue to restart pagination.');
    }
  }

  const { data, error } = await db.rpc('casefile_list_cases', {
    p_slug: slug, p_limit: limit + 1, p_stage: requestedStage.data,
    p_after_time: after?.updatedAt ?? null, p_after_ref: after?.caseRef ?? null,
    p_search: search,
  });
  if (error) return databaseFailure(error);
  const parsed = summary.array().safeParse(data);
  if (!parsed.success) return unavailable();

  const items = parsed.data.slice(0, limit);
  const last = items.at(-1);
  const nextCursor = last && parsed.data.length > limit
    ? Buffer.from(JSON.stringify({ updatedAt: last.updatedAt, caseRef: last.caseRef, stage: requestedStage.data, search })).toString('base64url')
    : null;
  return { items, nextCursor, asOf: new Date().toISOString() };
}

export async function getCase(request: Request, slug: string, reference: string) {
  const db = await authenticated(request);
  if (db instanceof Response) return db;
  const result = await readCase(db, slug, reference);
  return result instanceof Response ? result : json(result);
}

export async function readCase(db: SupabaseClient, slug: string, reference: string) {
  const { data, error } = await db.rpc('casefile_get_case', { p_slug: slug, p_case_ref: reference });
  if (error) return databaseFailure(error);
  const parsed = detail.safeParse(data);
  return parsed.success ? parsed.data : unavailable();
}

export async function writeCase(request: Request, slug: string, reference: string | null) {
  const db = await authenticated(request);
  if (db instanceof Response) return db;

  const payload = await readJson(request);
  if (payload instanceof Response) return payload;
  const result = await executeCase(db, slug, reference, request.headers.get('idempotency-key'), payload);
  return result instanceof Response ? result : json(result, reference === null ? 201 : 200);
}

export async function executeCase(db: SupabaseClient, slug: string, reference: string | null, retry: unknown, payload: unknown) {
  const retryKey = key.safeParse(retry);
  if (!retryKey.success) return failure(422, 'invalid_input', 'Send a valid Idempotency-Key.');

  const input = reference === null
    ? z.strictObject({ payload: draft }).transform(({ payload }) => ({ type: 'createCase', expectedVersion: null, payload })).safeParse(payload)
    : command.safeParse(payload);
  if (!input.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of input.error.issues) {
      const field = issue.path.map(String).join('.') || 'request';
      (fieldErrors[field] ??= []).push(issue.message);
    }
    return failure(422, 'invalid_input', 'Check the case fields and try again.', fieldErrors);
  }

  const { data, error } = await db.rpc('casefile_write_case', {
    p_slug: slug, p_command: input.data.type, p_case_ref: reference,
    p_expected_version: input.data.expectedVersion, p_retry_key: retryKey.data, p_fields: input.data.payload,
  });
  if (error) return databaseFailure(error);
  const parsed = written.safeParse(data);
  return parsed.success ? parsed.data : unavailable();
}
