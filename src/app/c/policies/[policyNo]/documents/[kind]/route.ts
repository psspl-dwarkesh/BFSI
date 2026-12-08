// Policy documents as PDF (§7.11 REN-11): GET /c/policies/<policyNo>/documents/<schedule|receipt|tax-certificate>.
// Only the policyholder can download; the PDF is built from the issued records on each request.

import { read } from '@/server/command';
import { getActor } from '@/server/session';
import { DOCUMENT_TITLES, availableDocuments, loadPolicyDocumentData, renderPolicyDocument, type PolicyDocumentKind } from '@/server/documents/policy-documents';

export const dynamic = 'force-dynamic';

const KINDS = new Set<PolicyDocumentKind>(['schedule', 'receipt', 'tax-certificate']);

export async function GET(request: Request, { params }: { params: Promise<{ policyNo: string; kind: string }> }) {
  const { policyNo, kind } = await params;
  const actor = await getActor();
  if (!actor) return Response.redirect(new URL(`/sign-in?portal=customer&next=${encodeURIComponent(`/c/policies/${policyNo}`)}`, request.url), 303);
  if (actor.userKind !== 'customer' || !actor.partyId) return new Response('Not found', { status: 404 });
  if (!KINDS.has(kind as PolicyDocumentKind)) return new Response('Not found', { status: 404 });

  const doc = kind as PolicyDocumentKind;
  const result = await read(async (db, at) => {
    const data = await loadPolicyDocumentData(db, actor.partyId!, policyNo);
    if (!data || !availableDocuments(data).includes(doc)) return null;
    return renderPolicyDocument(doc, data, at);
  });
  if (!result) return new Response('Not found', { status: 404 });

  const download = new URL(request.url).searchParams.get('download') === '1';
  const filename = `${DOCUMENT_TITLES[doc].file}-${policyNo}.pdf`;
  return new Response(Buffer.from(result), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
