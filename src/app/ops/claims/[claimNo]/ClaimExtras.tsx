// Staff panels for Claim 360 and adjudication: the itemised bill lines with their sources and checks (health), and
// the advisory damage estimate with the cash offer state (motor).
import { formatDateTime } from '@/i18n';
import type { BillView } from '@/server/domain/claims/bill-entry';
import type { MotorOfferView } from '@/server/domain/claims/motor';
import { Alert, Amount, Badge, Card, CardBody, CardHeader, KeyValueList, LineItemTable, StatusChip, type StatusTone } from '@/ui';
import { SavedBillLines } from '@/app/c/claims/[claimNo]/bill/SavedBillLines';
import { ProcessorBillForm } from './ProcessorBillForm';

const SOURCE_LABEL = { hospital: 'Hospital', customer: 'Customer', processor: 'Processor' } as const;

export function BillLinesStatus({ view }: { view: BillView }) {
  const b = view.breakup;
  if (!b?.lines.length) return <StatusChip tone="warning" size="sm" icon="flag">No bill lines</StatusChip>;
  return (
    <span className="bl-inline">
      {b.confirmedBy ? <StatusChip tone="good" size="sm">Confirmed</StatusChip> : view.stp.ok ? <StatusChip tone="good" size="sm">From the hospital</StatusChip> : <StatusChip tone="warning" size="sm">Needs confirmation</StatusChip>}
      {view.mismatches.length ? <StatusChip tone="warning" size="sm" icon="alert">Total mismatch</StatusChip> : null}
    </span>
  );
}

export function BillLinesBody({ claimNo, view, canEdit }: { claimNo: string; view: BillView; canEdit: boolean }) {
  const b = view.breakup;
  const sources = b ? [...new Set(b.lines.map((l) => l.source))] : [];
  return (
    <div className="pg-stack">
      {!b?.lines.length ? (
        <Alert tone="warning" title="No itemised bill lines" compact>
          {view.claimType === 'cashless'
            ? 'The hospital has not sent an itemised final bill. Enter the lines from the bill before the discharge settlement.'
            : 'Nothing was entered from the final bill. Enter the lines from the bill. Straight-through approval stays closed until then.'}
        </Alert>
      ) : null}
      {view.mismatches.map((m) => <Alert key={m.code} tone="warning" compact>{m.text}.</Alert>)}
      {!view.stp.ok && b?.lines.length && view.stp.reason ? <Alert tone="info" compact>{view.stp.reason}.</Alert> : null}
      {b?.lines.length ? (
        <>
          <KeyValueList columns={3} items={[
            { label: 'Lines total', value: <Amount paise={view.totalPaise} strong /> },
            { label: 'Claimed', value: view.claimedPaise !== null ? <Amount paise={view.claimedPaise} /> : '-' },
            { label: view.claimType === 'cashless' ? 'Final bill (discharge request)' : 'Final bill total read from the document', value: view.finalBillPaise !== null ? <Amount paise={view.finalBillPaise} /> : 'Not read' },
            { label: 'Last entered', value: `${b.enteredByName || SOURCE_LABEL[b.enteredByRole]} · ${formatDateTime(b.enteredAt)}`, hint: SOURCE_LABEL[b.enteredByRole] },
            { label: 'Confirmed', value: b.confirmedByName ? `${b.confirmedByName} · ${formatDateTime(b.confirmedAt!)}` : 'Not yet' },
            { label: 'Sources', value: <span className="pg-cluster">{sources.map((s) => <Badge key={s} tone="outline">{SOURCE_LABEL[s]}</Badge>)}</span> },
          ]} />
          <SavedBillLines lines={b.lines} showSource caption={`Bill lines for ${claimNo}`} />
        </>
      ) : null}
      {canEdit && view.editable ? (
        <details className="pg-stack pg-stack--tight" open={!b?.lines.length}>
          <summary>{b?.lines.length ? 'Correct or confirm the lines' : 'Enter the lines from the final bill'}</summary>
          <ProcessorBillForm claimNo={claimNo} revision={b?.revision ?? 0} claimedPaise={view.claimedPaise} finalBillPaise={view.finalBillPaise}
            billTotalPaise={b?.billTotalPaise ?? view.finalBillPaise ?? view.claimedPaise}
            initial={(b?.lines ?? []).map((l) => ({ category: l.category, description: l.description, days: l.days, quantity: l.quantity, amountPaise: l.amountPaise, source: l.source }))} />
        </details>
      ) : null}
    </div>
  );
}

export function BillLinesPanel({ claimNo, view, canEdit }: { claimNo: string; view: BillView; canEdit: boolean }) {
  return (
    <Card>
      <CardHeader title="Bill lines" icon="receipt" subtitle="The itemised final bill, with where each line came from" actions={<BillLinesStatus view={view} />} />
      <CardBody><BillLinesBody claimNo={claimNo} view={view} canEdit={canEdit} /></CardBody>
    </Card>
  );
}

const OFFER_LABEL: Record<MotorOfferView['state']['kind'], [string, StatusTone]> = {
  none: ['No offer', 'neutral'], open: ['Open', 'info'], waiting_documents: ['Open, waiting for documents', 'info'], accepted: ['Accepted', 'good'],
  declined: ['Declined', 'neutral'], expired: ['Expired', 'warning'], ineligible: ['Not offered', 'neutral'], closed: ['No longer applies', 'neutral'],
};

export function MotorOfferPanel({ view }: { view: MotorOfferView }) {
  const [label, tone] = OFFER_LABEL[view.state.kind];
  const offer = view.offer;
  return (
    <Card>
      <CardHeader title="Damage estimate and cash offer" icon="car" subtitle="Guided estimate: the parts the customer marked, priced from the parts table. No photos are read. It is never the decision of record."
        actions={<StatusChip tone={tone} size="sm">{label}</StatusChip>} />
      <CardBody className="pg-stack">
        <KeyValueList columns={3} items={[
          { label: 'Guided estimate', value: view.estimate ? <Amount paise={view.estimate.totalPaise} strong /> : 'Not run', hint: view.estimate ? formatDateTime(view.estimate.createdAt) : undefined },
          { label: 'Cash offer', value: offer ? <Amount paise={offer.amountPaise} variant="payable" strong /> : '-', hint: offer ? `Valid until ${formatDateTime(offer.validUntil)}` : undefined },
          { label: 'Damaged parts', value: view.panels.length ? view.panels.map((p) => `${p.panel.replace(/_/g, ' ')} (${p.severity})`).join(', ') : 'None marked' },
          ...(view.acceptedAt ? [{ label: 'Accepted', value: formatDateTime(view.acceptedAt) }] : []),
          ...(view.declinedAt ? [{ label: 'Declined', value: formatDateTime(view.declinedAt), hint: view.declineReason ?? undefined }] : []),
        ]} />
        {view.state.reason && view.state.kind !== 'open' ? <p className="pg-small pg-muted">{view.state.reason.en}</p> : null}
        {view.estimate?.lines.length ? (
          <details>
            <summary className="pg-small">Estimate lines ({view.estimate.lines.length})</summary>
            <LineItemTable caption="Guided estimate lines" captionHidden
              items={view.estimate.lines.map((l) => ({ id: String(l.lineNo), description: l.description, category: l.action ? `${l.category} · ${l.action}` : l.category, claimedPaise: l.amountPaise, payablePaise: l.amountPaise, deductedPaise: 0 }))} />
          </details>
        ) : null}
      </CardBody>
    </Card>
  );
}
