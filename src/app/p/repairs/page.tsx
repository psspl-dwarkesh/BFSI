// P6 Repairs & delivery (garage): repair-stage milestones, ready date and delivery confirmation; start the repair,
// mark it ready and send the final invoice (once per job).
import type { Metadata } from 'next';
import { formatDate, formatDateTime, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { garageRepairs, type RepairCase } from '@/server/read/partner';
import {
  Amount, Card, CardBody, CardHeader, ClaimStatusChip, EmptyState, PageHeader, ProgressSteps, StatusChip,
} from '@/ui';
import { InvoiceForm, MarkReadyForm, StartRepairForm } from './InvoiceForm';

export const metadata: Metadata = { title: 'Repairs & delivery' };
export const dynamic = 'force-dynamic';

const STAGES = ['awaiting_estimate', 'estimate_submitted', 'authorised', 'in_repair', 'ready', 'delivered'] as const;
const STAGE_LABEL: Record<string, string> = {
  awaiting_estimate: 'Awaiting estimate', estimate_submitted: 'Estimate submitted', authorised: 'Authorised',
  in_repair: 'In repair', ready: 'Ready for delivery', delivered: 'Delivered',
};

export default async function RepairsPage() {
  const [actor, locale] = await Promise.all([requirePageRole('partner', 'garage'), getLocale()]);
  const cases = await read((db, at) => garageRepairs(db, actor, at));
  const invoiceOptions = cases
    .filter((c) => c.claimNo && !c.invoiceNo && ['authorised', 'in_repair', 'ready'].includes(c.repairStage ?? ''))
    .map((c) => ({ claimNo: c.claimNo as string, customer: c.customer }));

  return (
    <div className="pg">
      <PageHeader title="Repairs & delivery" subtitle={actor.partnerName ?? undefined} />

      <div className="pp-layout pp-layout--single">
        <div className="pp-main">
      {cases.length ? cases.map((c: RepairCase, i) => {
        const idx = c.repairStage ? STAGES.indexOf(c.repairStage as (typeof STAGES)[number]) : 0;
        return (
          <Card key={c.claimNo ?? `row-${i}`}>
            <CardHeader
              title={<span className="pg-num">{c.claimNo ?? '—'}</span>}
              subtitle={c.customer}
              level={3}
              actions={<ClaimStatusChip status={c.status} audience="customer" locale={locale} size="sm" />}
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
              {c.invoiceNo ? <p className="pg-small pg-muted">Final invoice {c.invoiceNo} sent</p> : null}
              {c.claimNo && c.repairStage === 'authorised' ? <StartRepairForm claimNo={c.claimNo} /> : null}
              {c.claimNo && c.repairStage === 'in_repair' ? <MarkReadyForm claimNo={c.claimNo} /> : null}
            </CardBody>
          </Card>
        );
      }) : (
        <Card><CardBody><EmptyState title="No vehicles in repair" body="Authorised repairs will show their milestones here." icon="car" compact /></CardBody></Card>
      )}

      <Card>
        <CardHeader title="Submit a final invoice" subtitle="The invoice follows an authorised repair and unlocks payment to the garage" icon="receipt" />
        <CardBody>
          <InvoiceForm claims={invoiceOptions}
            empty={<EmptyState title="No invoices due" body="An authorised repair without a final invoice appears here." icon="receipt" compact />} />
        </CardBody>
      </Card>
        </div>
      </div>
    </div>
  );
}
