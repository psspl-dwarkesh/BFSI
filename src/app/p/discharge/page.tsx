// P3 Discharge & billing (hospital_desk, tpa): cashless claims at this hospital with line-level bill
// adjudication (payable / non-payable + clause) and the discharge pre-auth clock. The desk raises the discharge
// request here with the itemised final bill; those lines are what the settlement adjudicates.
import type { Metadata } from 'next';
import { formatDate, getLocale, storedText } from '@/i18n';
import { clockOffsetMs } from '@/server/clock';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { billCategoryLabel } from '@/server/domain/claims/bill-lines';
import { hospitalDischarge, type PreauthRequest } from '@/server/read/partner';
import {
  Amount, BarChart, Card, KeyValueList, CardBody, CardHeader, ClaimStatusChip, DataTable, EmptyState, LineItemTable, PageHeader, PromiseClock,
  StatTile, formatChartValue, type DataTableColumn,
} from '@/ui';
import { HelpCard } from '../_components/blocks';
import { copyFor } from '../_components/copy';
import { DischargeForm } from './DischargeForm';

export const metadata: Metadata = { title: 'Discharge & billing' };
export const dynamic = 'force-dynamic';

export default async function DischargePage() {
  const [actor, locale] = await Promise.all([requirePageRole('partner', 'hospital_desk', 'tpa'), getLocale()]);
  const { data, offsetMs } = await read(async (db, at) => ({ data: await hospitalDischarge(db, actor, at), offsetMs: await clockOffsetMs() }));
  const adjudicated = data.cases.filter((c) => c.lines.length);
  const totalDeducted = adjudicated.reduce((s, c) => s + c.lines.reduce((t, l) => t + Number(l.deductionPaise), 0), 0);
  const c = copyFor(locale);
  const allLines = adjudicated.flatMap((x) => x.lines);
  const claimedTotal = allLines.reduce((s, l) => s + Number(l.claimedPaise), 0);
  const payableTotal = allLines.reduce((s, l) => s + Number(l.payablePaise), 0);
  const byCategory = new Map<string, number>();
  for (const l of allLines) {
    const label = billCategoryLabel(l.category, locale);
    if (Number(l.deductionPaise) > 0) byCategory.set(label, (byCategory.get(label) ?? 0) + Number(l.deductionPaise));
  }
  const topCategories = [...byCategory.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([label, value]) => ({ label, value }));
  const ready = new Set(data.readyForDischarge);
  // The patient is still admitted: the claim is in assessment and its admission was authorised with no discharge raised yet.
  const dischargeOptions = data.cases
    .filter((c) => c.claimNo && ready.has(c.claimNo) && (c.status === 'under_assessment' || c.status === 'under_validation'))
    .map((c) => ({ claimNo: c.claimNo as string, patient: c.patient }));

  const reqColumns: DataTableColumn<PreauthRequest>[] = [
    { key: 'requestNo', header: 'Request', rowHeader: true, render: (r) => <span className="pg-num">{r.requestNo}</span> },
    { key: 'patient', header: 'Patient', render: (r) => r.patient ?? '—' },
    { key: 'bill', header: 'Final bill', align: 'end', render: (r) => <Amount paise={r.estimatePaise} locale={locale} /> },
    { key: 'approved', header: 'Approved', align: 'end', render: (r) => (r.approvedPaise != null ? <Amount paise={r.approvedPaise} locale={locale} variant="payable" /> : '—') },
    {
      key: 'clock', header: '3-hour clock',
      render: (r) => (r.status === 'requested' || r.status === 'referred' || r.status === 'queried'
        ? <PromiseClock startedAt={r.requestedAt} dueAt={r.dueAt} label="3-hour discharge decision" compact serverNowOffsetMs={offsetMs} locale={locale} />
        : <span className="pg-small pg-muted">{r.status === 'approved' ? 'Authorised' : r.status === 'denial_recommended' ? 'With a manager' : r.status.replace(/_/g, ' ')}{r.decidedAt ? ` · ${formatDate(r.decidedAt, locale)}` : ''}</span>),
    },
  ];

  return (
    <div className="pg">
      <PageHeader title="Discharge & billing" subtitle={actor.partnerName ?? undefined} />

      <div className="pp-kpis">
        <StatTile label="Cashless claims" value={String(data.cases.length)} icon="hospital" />
        <StatTile label="Bills adjudicated" value={String(adjudicated.length)} icon="receipt" tone="info" />
        <StatTile label="Deducted (non-payable)" value={<Amount paise={totalDeducted} locale={locale} variant="deduction" />} icon="percent" tone={totalDeducted ? 'warning' : 'neutral'} />
        <StatTile label={c.dShare} value={claimedTotal ? formatChartValue(Math.round((payableTotal / claimedTotal) * 100), 'percent', locale) : '-'} icon="check-circle" tone="good" />
      </div>

      <div className="pp-layout pg-flow">
        <div className="pp-main">

      <Card>
        <CardHeader title="Discharge requests" subtitle="Final-bill pre-authorisation with the 3-hour promise clock" icon="clock" />
        <CardBody>
          <DataTable caption="Discharge requests" captionHidden rowKey={(r) => r.requestNo} rows={data.requests} columns={reqColumns}
            empty={<EmptyState title="No discharge requests yet" body="Discharge requests you raise appear here with their 3-hour clock. Adjudicated bills are shown below." icon="inbox" compact />} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Raise a discharge request" subtitle="Submit the itemised final bill for the 3-hour discharge authorisation" icon="receipt" />
        <CardBody>
          {dischargeOptions.length
            ? <DischargeForm cases={dischargeOptions} />
            : <EmptyState title="No admissions ready for discharge" body="An admission appears here once its cashless request is authorised. Raise new requests on the pre-authorisation desk." icon="receipt" compact />}
        </CardBody>
      </Card>

      <section className="pg-stack" aria-labelledby="adj-title">
        <h2 id="adj-title" className="pg-section-title">Bill adjudication</h2>
        <div className="pp-cards">
        {adjudicated.length ? adjudicated.map((c, i) => (
          <Card key={c.claimNo ?? `row-${i}`}>
            <CardHeader
              title={<span className="pg-num">{c.claimNo ?? '—'}</span>}
              subtitle={c.patient}
              level={3}
              actions={<ClaimStatusChip status={c.status} audience="staff" size="sm" />}
            />
            <CardBody className="pg-stack">
              {c.reportedAt ? <p className="pg-small pg-muted">Reported {formatDate(c.reportedAt, locale)}</p> : null}
              <LineItemTable locale={locale} caption={`Bill adjudication for ${c.claimNo ?? 'claim'}`} captionHidden
                items={c.lines.map((l) => ({
                  id: l.id, description: l.description, category: billCategoryLabel(l.category, locale),
                  claimedPaise: Number(l.claimedPaise), payablePaise: Number(l.payablePaise), deductedPaise: Number(l.deductionPaise),
                  reason: storedText(l.explanation, locale) ?? undefined, clause: l.clause ? { label: `Clause ${l.clause}` } : undefined,
                }))} />
            </CardBody>
          </Card>
        )) : <EmptyState title="No adjudicated bills" body="Bill lines appear once a cashless claim has been assessed." icon="receipt" headingLevel={3} compact />}
        </div>
      </section>
        </div>
        <aside className="pp-side">
          <Card>
            <CardHeader title={c.dSumTitle} subtitle={c.dSumSub} icon="receipt" level={3} />
            <CardBody>
              <KeyValueList items={[
                { label: c.dClaimed, value: <Amount paise={claimedTotal} locale={locale} /> },
                { label: c.dPayable, value: <Amount paise={payableTotal} locale={locale} variant="payable" /> },
                { label: c.dDeducted, value: <Amount paise={totalDeducted} locale={locale} variant="deduction" /> },
              ]} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={c.dTopTitle} subtitle={c.dTopSub} icon="percent" level={3} />
            <CardBody>
              {topCategories.length
                ? <BarChart title={c.dTopTitle} data={topCategories} format="inr" locale={locale} categoryLabel={c.dTopCat} valueLabel={c.dTopValue} headingLevel={4} />
                : <EmptyState title={c.noData} icon="percent" compact headingLevel={4} />}
            </CardBody>
          </Card>
          <HelpCard role="hospital" locale={locale} />
        </aside>
      </div>
    </div>
  );
}
