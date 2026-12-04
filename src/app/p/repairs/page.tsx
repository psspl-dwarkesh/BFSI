// P6 Repairs & delivery (garage): repair-stage milestones, ready date and delivery confirmation. Read-only.
import type { Metadata } from 'next';
import { formatDate, formatDateTime, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { garageRepairs, type RepairCase } from '@/server/read/partner';
import { garageStats } from '@/server/read/partner-overview';
import {
  Amount, Card, CardBody, CardHeader, ClaimStatusChip, EmptyState, Input, PageHeader, ProgressSteps, StatTile, StatusChip, SubmitButton,
} from '@/ui';
import { GarageInsights, HelpCard } from '../_components/blocks';
import { markReadyAction, startRepairAction } from './actions';
import { InvoiceForm } from './InvoiceForm';

export const metadata: Metadata = { title: 'Repairs & delivery' };
export const dynamic = 'force-dynamic';

const STAGES = ['awaiting_estimate', 'estimate_submitted', 'authorised', 'in_repair', 'ready', 'delivered'] as const;
const STAGE_LABEL: Record<string, string> = {
  awaiting_estimate: 'Awaiting estimate', estimate_submitted: 'Estimate submitted', authorised: 'Authorised',
  in_repair: 'In repair', ready: 'Ready for delivery', delivered: 'Delivered',
};

export default async function RepairsPage() {
  const [actor, locale] = await Promise.all([requirePageRole('partner', 'garage'), getLocale()]);
  const { cases, stats } = await read(async (db, at) => {
    const [cases, stats] = await Promise.all([garageRepairs(db, actor, at), garageStats(db, actor, at)]);
    return { cases, stats };
  });
  const inRepair = cases.filter((c) => c.repairStage && !['ready', 'delivered'].includes(c.repairStage)).length;
  const ready = cases.filter((c) => c.repairStage === 'ready').length;
  const delivered = cases.filter((c) => c.repairStage === 'delivered').length;
  const invoiceOptions = cases
    .filter((c) => c.claimNo && ['authorised', 'in_repair', 'ready'].includes(c.repairStage ?? ''))
    .map((c) => ({ claimNo: c.claimNo as string, customer: c.customer }));

  return (
    <div className="pg">
      <PageHeader title="Repairs & delivery" subtitle={actor.partnerName ?? undefined} />

      <div className="pp-kpis">
        <StatTile label="In repair" value={String(inRepair)} icon="wrench" tone={inRepair ? 'info' : 'neutral'} />
        <StatTile label="Ready for delivery" value={String(ready)} icon="car" tone={ready ? 'warning' : 'neutral'} />
        <StatTile label="Delivered" value={String(delivered)} icon="check-circle" tone="good" />
        <StatTile label="Average days to delivery" value={stats.avgRepairDays != null ? String(stats.avgRepairDays) : '-'} icon="clock" hint="From claim report to delivery" />
      </div>

      <div className="pp-layout pg-flow">
        <div className="pp-main">
      {cases.length ? cases.map((c: RepairCase, i) => {
        const idx = c.repairStage ? STAGES.indexOf(c.repairStage as (typeof STAGES)[number]) : 0;
        return (
          <Card key={c.claimNo ?? `row-${i}`}>
            <CardHeader
              title={<span className="pg-num">{c.claimNo ?? '—'}</span>}
              subtitle={c.customer}
              level={3}
              actions={<ClaimStatusChip status={c.status} audience="staff" size="sm" />}
            />
            <CardBody className="pg-stack">
              <ProgressSteps current={idx < 0 ? 0 : idx} locale={locale} label={`Repair progress for ${c.claimNo ?? 'claim'}`}
                steps={STAGES.map((s) => ({ label: STAGE_LABEL[s] }))} />
              <div className="pg-cluster pg-cluster--between pg-small">
                <span className="pg-muted">Estimate <Amount paise={Number(c.claimedPaise ?? 0)} locale={locale} /></span>
                {c.readyDate ? <StatusChip tone="info" size="sm" icon="calendar">Ready {formatDate(c.readyDate, locale)}</StatusChip> : null}
                {c.deliveryConfirmedAt
                  ? <StatusChip tone="good" size="sm" icon="check-circle">Delivered {formatDateTime(c.deliveryConfirmedAt, locale)}</StatusChip>
                  : <span className="pg-muted">Delivery not confirmed</span>}
              </div>
              {c.claimNo && c.repairStage === 'authorised' ? (
                <form action={startRepairAction} className="pg-actions">
                  <input type="hidden" name="claimNo" value={c.claimNo} />
                  <SubmitButton icon="wrench" pendingLabel="Starting repair">Start repair</SubmitButton>
                </form>
              ) : null}
              {c.claimNo && c.repairStage === 'in_repair' ? (
                <form action={markReadyAction} className="pg-cluster" style={{ alignItems: 'flex-end' }}>
                  <input type="hidden" name="claimNo" value={c.claimNo} />
                  <Input name="readyDate" type="date" label="Ready date" optional />
                  <SubmitButton icon="check-circle" pendingLabel="Marking ready">Mark ready for delivery</SubmitButton>
                </form>
              ) : null}
            </CardBody>
          </Card>
        );
      }) : (
        <Card><CardBody><EmptyState title="No vehicles in repair" body="Authorised repairs will show their milestones here." icon="car" compact /></CardBody></Card>
      )}

      {invoiceOptions.length ? (
        <Card>
          <CardHeader title="Submit a final invoice" subtitle="The invoice follows an authorised repair and unlocks payment to the garage" icon="receipt" />
          <CardBody><InvoiceForm claims={invoiceOptions} /></CardBody>
        </Card>
      ) : null}
        </div>
        <aside className="pp-side">
          <GarageInsights stats={stats} locale={locale} />
          <HelpCard role="garage" locale={locale} />
        </aside>
      </div>
    </div>
  );
}
