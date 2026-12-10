// O/C15 Service requests: the queue of customer policy-change requests (correction, add-on, cancellation,
// reinstatement, nominee and contact changes). Contact centre and renewal operations complete or reject each one
// with a note the customer reads. A completed nominee change writes the nominee on the policy.
import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { opsServiceRequests } from '@/server/read/ops';
import { Badge, Card, CardBody, CardHeader, EmptyState, PageHeader, StatTile, StatusChip } from '@/ui';
import { titleCase } from '../labels';
import { ServiceRequestForm } from './ServiceRequestForm';

export const metadata: Metadata = { title: 'Service requests' };
export const dynamic = 'force-dynamic';

const KIND_LABELS: Record<string, string> = {
  correction: 'Correction', endorsement: 'Add-on or endorsement', cancellation: 'Cancellation', reinstatement: 'Reinstatement',
  contact_change: 'Contact change', nominee_change: 'Nominee change', port_in: 'Port in', port_out: 'Port out',
};

export default async function OpsServiceRequestsPage() {
  const actor = await requirePageRole('ops', 'contact_centre', 'renewal_ops', 'claims_manager', 'underwriter');
  const canClose = actor.roles.some((r) => ['contact_centre', 'renewal_ops', 'underwriter'].includes(r));
  const { open, recent, nowMs } = await read(async (db, at) => ({
    open: await opsServiceRequests(db, true),
    recent: await opsServiceRequests(db, false),
    nowMs: at.getTime(),
  }));
  const overdue = open.filter((r) => Date.parse(r.dueAt) < nowMs).length;

  return (
    <div className="pg">
      <PageHeader title="Service requests" subtitle="Policy-change requests from customers. Complete or reject each one with a note the customer reads." />
      <div className="ops-kpis">
        <StatTile label="Open" value={open.length} tone={open.length ? 'warning' : 'neutral'} icon="inbox" />
        <StatTile label="Overdue" value={overdue} tone={overdue ? 'critical' : 'neutral'} icon="clock" />
        <StatTile label="Closed recently" value={recent.length} icon="check-circle" />
      </div>

      <Card>
        <CardHeader title="Open requests" icon="inbox" />
        <CardBody>
          {open.length ? (
            <ul className="pg-list pg-list--divided" role="list">
              {open.map((r) => {
                const late = Date.parse(r.dueAt) < nowMs;
                return (
                  <li key={r.id} className="pg-stack pg-stack--tight">
                    <div className="pg-cluster pg-cluster--between">
                      <span><strong className="pg-num">{r.requestNo}</strong> <span className="pg-muted">· {KIND_LABELS[r.kind] ?? titleCase(r.kind)}</span> · {r.holder}{r.policyNo ? <> · <Link href={`/ops/claims?policy=${r.policyNo}`} className="pg-num">{r.policyNo}</Link></> : null}</span>
                      <StatusChip tone={late ? 'critical' : 'info'} size="sm" icon="clock">{late ? 'Overdue' : `Due ${formatDate(r.dueAt)}`}</StatusChip>
                    </div>
                    {r.summary ? <p className="pg-small">{r.summary}</p> : null}
                    <p className="pg-small pg-muted">Raised {formatDate(r.raisedAt)}</p>
                    {canClose ? <ServiceRequestForm id={r.id} /> : <p className="pg-small pg-muted">Contact centre or renewal operations close this request.</p>}
                  </li>
                );
              })}
            </ul>
          ) : <EmptyState title="No open requests" body="New policy-change requests appear here." icon="inbox" compact />}
        </CardBody>
      </Card>

      {recent.length ? (
        <Card>
          <CardHeader title="Recently closed" icon="history" />
          <CardBody>
            <ul className="pg-list pg-list--divided" role="list">
              {recent.map((r) => (
                <li key={r.id} className="pg-cluster pg-cluster--between">
                  <span><strong className="pg-num">{r.requestNo}</strong> <span className="pg-muted">· {KIND_LABELS[r.kind] ?? titleCase(r.kind)}</span> · {r.holder}</span>
                  <Badge tone="outline">{titleCase(r.status)}</Badge>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}
