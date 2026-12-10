// Customer 360 profile: one customer's policies, claims, renewals, complaints and service requests on one screen,
// with the claims-to-renewal signals that link them. Read only. Contact details are masked; a staff member reveals
// the full mobile or email on the claim, where the reveal is logged with a reason.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatDate } from '@/i18n';
import { CLAIM_STATUS_LABELS, RENEWAL_STATUS_LABELS } from '@/server/core/types';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { opsCustomerProfile } from '@/server/read/ops-customers';
import { Amount, Badge, Card, CardBody, CardHeader, DataTable, EmptyState, KeyValue, PageHeader, StatTile, StatusChip, type DataTableColumn } from '@/ui';
import { CLAIM_TYPE_LABELS, GRIEVANCE_CATEGORY_LABELS, GRIEVANCE_STATUS_LABELS, titleCase } from '../../labels';

export const generateMetadata = async ({ params }: { params: Promise<{ partyNo: string }> }): Promise<Metadata> =>
  ({ title: `Customer ${(await params).partyNo}` });
export const dynamic = 'force-dynamic';

const SR_KIND_LABELS: Record<string, string> = {
  port_out: 'Port out', port_in: 'Port in', cancellation: 'Cancellation', correction: 'Correction',
  contact_change: 'Contact change', endorsement: 'Endorsement', nominee_change: 'Nominee change', reinstatement: 'Reinstatement',
};
const SR_STATUS_TONE: Record<string, 'good' | 'warning' | 'neutral' | 'critical'> = {
  open: 'warning', in_progress: 'warning', completed: 'good', rejected: 'critical', withdrawn: 'neutral',
};

export default async function OpsCustomerProfilePage({ params }: { params: Promise<{ partyNo: string }> }) {
  const { partyNo } = await params;
  await requirePageRole('ops', 'contact_centre', 'claims_manager', 'retention_specialist', 'grievance_officer', 'renewal_ops');
  const c = await read((db) => opsCustomerProfile(db, partyNo));
  if (!c) notFound();

  const activePolicies = c.policies.filter((p) => p.status === 'active').length;
  const openClaims = c.claims.filter((cl) => !['paid', 'rejected', 'closed', 'withdrawn'].includes(cl.status)).length;
  const openComplaints = c.grievances.filter((g) => !['resolved', 'closed'].includes(g.status)).length;

  const policyCols: DataTableColumn<(typeof c.policies)[number]>[] = [
    { key: 'policyNo', header: 'Policy', rowHeader: true, render: (p) => <span className="pg-num">{p.policyNo}</span> },
    { key: 'plan', header: 'Plan', render: (p) => <>{p.planName} <span className="pg-muted">· {titleCase(p.line)}</span></> },
    { key: 'sum', header: 'Sum insured', align: 'end', hideBelow: 'sm', render: (p) => <Amount paise={p.sumInsuredPaise} /> },
    { key: 'premium', header: 'Premium', align: 'end', hideBelow: 'md', render: (p) => <Amount paise={p.premiumPaise} /> },
    { key: 'end', header: 'Renews', align: 'end', hideBelow: 'sm', render: (p) => formatDate(p.periodEnd) },
    { key: 'status', header: 'Status', render: (p) => <Badge tone="outline">{titleCase(p.status)}</Badge> },
  ];
  const claimCols: DataTableColumn<(typeof c.claims)[number]>[] = [
    { key: 'claimNo', header: 'Claim', rowHeader: true, render: (cl) => <Link href={`/ops/claims/${cl.claimNo}`} className="pg-num">{cl.claimNo}</Link> },
    { key: 'type', header: 'Type', hideBelow: 'sm', render: (cl) => <>{CLAIM_TYPE_LABELS[cl.type as keyof typeof CLAIM_TYPE_LABELS] ?? titleCase(cl.type)} <span className="pg-muted">· {titleCase(cl.line)}</span></> },
    { key: 'claimed', header: 'Claimed', align: 'end', hideBelow: 'sm', render: (cl) => (cl.claimedPaise != null ? <Amount paise={cl.claimedPaise} /> : '—') },
    { key: 'at', header: 'Reported', align: 'end', hideBelow: 'md', render: (cl) => formatDate(cl.registeredAt) },
    { key: 'status', header: 'Status', render: (cl) => <Badge tone="outline">{CLAIM_STATUS_LABELS[cl.status as keyof typeof CLAIM_STATUS_LABELS] ?? titleCase(cl.status)}</Badge> },
  ];
  const renewalCols: DataTableColumn<(typeof c.renewals)[number]>[] = [
    { key: 'renewalNo', header: 'Renewal', rowHeader: true, render: (r) => <span className="pg-num">{r.renewalNo}</span> },
    { key: 'due', header: 'Due', align: 'end', render: (r) => formatDate(r.dueDate) },
    { key: 'risk', header: 'Risk', hideBelow: 'sm', render: (r) => (r.riskClass ? <StatusChip size="sm" tone={r.riskClass === 'red' ? 'critical' : r.riskClass === 'amber' ? 'warning' : 'good'}>{titleCase(r.riskClass)}</StatusChip> : '—') },
    { key: 'status', header: 'Status', render: (r) => <Badge tone="outline">{RENEWAL_STATUS_LABELS[r.status as keyof typeof RENEWAL_STATUS_LABELS] ?? titleCase(r.status)}</Badge> },
  ];

  return (
    <div className="pg">
      <PageHeader title={c.name} subtitle={`Customer ${c.partyNo}`} breadcrumbs={[{ label: 'Customer 360', href: '/ops/customers' }, { label: c.name }]} />

      <div className="ops-kpis">
        <StatTile label="Active policies" value={activePolicies} icon="umbrella" />
        <StatTile label="Open claims" value={openClaims} tone={openClaims ? 'warning' : 'neutral'} icon="file-text" />
        <StatTile label="Open complaints" value={openComplaints} tone={openComplaints ? 'warning' : 'neutral'} icon="gavel" />
        <StatTile label="KYC" value={titleCase(c.kycStatus)} tone={c.kycStatus === 'verified' ? 'good' : 'warning'} icon="shield" />
      </div>

      <Card>
        <CardHeader title="Contact" icon="user" subtitle="Masked by default. Reveal the full mobile or email on a claim, where the reason is logged." />
        <CardBody>
          <KeyValue columns={3} items={[
            { label: 'Mobile', value: <span className="pg-num">{c.mobileMasked}</span> },
            { label: 'Email', value: c.emailMasked },
            { label: 'City', value: c.city ?? '—' },
            { label: 'State', value: c.state ?? '—' },
            { label: 'Language', value: c.language === 'hi' ? 'Hindi' : 'English' },
            { label: 'Preferred channel', value: titleCase(c.preferredChannel) },
          ]} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Policies" icon="umbrella" />
        <CardBody>
          <DataTable caption="Policies" captionHidden rowKey={(p) => p.policyNo} rows={c.policies}
            empty={<EmptyState title="No policies" icon="umbrella" compact />} columns={policyCols} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Claims" icon="file-text" />
        <CardBody>
          <DataTable caption="Claims" captionHidden rowKey={(cl) => cl.claimNo} rows={c.claims}
            empty={<EmptyState title="No claims" icon="file-text" compact />} columns={claimCols} />
        </CardBody>
      </Card>

      <div className="ops-split">
        <Card>
          <CardHeader title="Renewals" icon="refresh" />
          <CardBody>
            <DataTable caption="Renewals" captionHidden rowKey={(r) => r.renewalNo} rows={c.renewals}
              empty={<EmptyState title="No renewals" icon="refresh" compact />} columns={renewalCols} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Claims to renewal" icon="activity" subtitle="Signals from this year's claims that shape next year's renewal" />
          <CardBody>
            {c.signals.length ? (
              <ul className="pg-list pg-list--divided" role="list">
                {c.signals.map((s, i) => (
                  <li key={i} className="pg-stack pg-stack--tight">
                    <span><strong>{titleCase(s.code.replace(/_/g, ' '))}</strong> <span className="pg-muted pg-small">· {formatDate(s.createdAt)}</span></span>
                    {s.detail ? <span className="pg-small pg-muted">{s.detail}</span> : null}
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="No signals yet" body="Claim activity that affects the renewal shows here." icon="activity" compact />}
          </CardBody>
        </Card>
      </div>

      <div className="ops-split">
        <Card>
          <CardHeader title="Complaints" icon="gavel" />
          <CardBody>
            {c.grievances.length ? (
              <ul className="pg-list pg-list--divided" role="list">
                {c.grievances.map((g) => (
                  <li key={g.complaintNo} className="pg-cluster pg-cluster--between">
                    <span><strong className="pg-num">{g.complaintNo}</strong> <span className="pg-muted">· {GRIEVANCE_CATEGORY_LABELS[g.category] ?? titleCase(g.category)}</span> <span className="pg-small pg-muted">· {formatDate(g.raisedAt)}</span></span>
                    <Badge tone="outline">{GRIEVANCE_STATUS_LABELS[g.status] ?? titleCase(g.status)}</Badge>
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="No complaints" icon="gavel" compact />}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Service requests" icon="clipboard" />
          <CardBody>
            {c.requests.length ? (
              <ul className="pg-list pg-list--divided" role="list">
                {c.requests.map((r) => (
                  <li key={r.requestNo} className="pg-cluster pg-cluster--between">
                    <span><strong className="pg-num">{r.requestNo}</strong> <span className="pg-muted">· {SR_KIND_LABELS[r.kind] ?? titleCase(r.kind)}</span> <span className="pg-small pg-muted">· {formatDate(r.raisedAt)}</span></span>
                    <StatusChip size="sm" tone={SR_STATUS_TONE[r.status] ?? 'neutral'}>{titleCase(r.status.replace(/_/g, ' '))}</StatusChip>
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="No service requests" icon="clipboard" compact />}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
