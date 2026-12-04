// O2 · Claims list — every claim in the signed-in staff member's line and region, open work first.
// Search, status filter and CSV export are handled client-side in ClaimsBrowser.
import type { Metadata } from 'next';
import { clockOffsetMs } from '@/server/clock';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { opsClaimsList } from '@/server/read/ops';
import { Badge, Card, CardBody, PageHeader } from '@/ui';
import { ClaimsBrowser } from './ClaimsBrowser';

export const metadata: Metadata = { title: 'Claims' };
export const dynamic = 'force-dynamic';

export default async function OpsClaimsPage() {
  const actor = await requirePortal('ops');
  const { rows, offsetMs } = await read(async (db, at) => ({
    rows: await opsClaimsList(db, actor, at),
    offsetMs: await clockOffsetMs(),
  }));
  const open = rows.filter((r) => !['paid', 'closed', 'rejected', 'withdrawn', 'closed_awaiting_documents'].includes(r.status));

  return (
    <div className="pg">
      <PageHeader
        title="Claims"
        subtitle="Every claim in your line and region. Open work is listed first; closed claims follow."
        meta={[<span key="n"><Badge tone="outline">{open.length} open</Badge></span>, <span key="t">{rows.length} in scope</span>]}
      />
      <Card><CardBody>
        <ClaimsBrowser rows={rows} offsetMs={offsetMs} />
      </CardBody></Card>
      <p className="pg-sample">Synthetic demo data · every name, number and amount is invented. Open a claim to see the full case on one screen.</p>
    </div>
  );
}
