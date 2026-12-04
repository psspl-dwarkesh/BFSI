import { now as clockNow } from '@/server/clock';
// C12 Payments & mandates: payment history, verified bank accounts (masked, cooling-off), active mandates with
// the next-debit preview. Auto-debit mandates follow the 24-hour pre-debit notice rule (§9.4).
import type { Metadata } from 'next';
import { getLocale, formatDate, formatRelative } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { customerPayments } from '@/server/read/customer';
import { Card, CardBody, CardHeader, PageHeader, StatusChip, EmptyState, Amount, DataTable, VerifiedBadge, CoolingOffBadge, KeyValueList, Alert, type StatusTone } from '@/ui';

export const metadata: Metadata = { title: 'Payments & mandates' };
export const dynamic = 'force-dynamic';

const PAY_TONE: Record<string, StatusTone> = { confirmed: 'good', instructed: 'info', awaiting_release: 'neutral', failed: 'critical', returned: 'critical', unknown: 'warning' };
const MANDATE_TONE: Record<string, StatusTone> = { active: 'good', paused: 'warning', cancelled: 'neutral', pending_authentication: 'info', needs_approval: 'warning' };

export default async function PaymentsPage() {
  const actor = await requirePortal('customer');
  const [locale, data] = await Promise.all([getLocale(), read((db) => customerPayments(db, actor))]);
  const hi = locale === 'hi';
  const now = (await clockNow()).getTime();

  return (
    <div className="pg">
      <PageHeader title={hi ? 'भुगतान और मैंडेट' : 'Payments & mandates'} subtitle={hi ? 'आपको मिले भुगतान, आपके सत्यापित बैंक खाते और ऑटो-डेबिट मैंडेट।' : 'Money we have paid you, your verified bank accounts, and any auto-debit mandates.'} />

      <Card>
        <CardHeader title={hi ? 'ऑटो-डेबिट मैंडेट' : 'Auto-debit mandates'} icon="refresh" level={3} />
        <CardBody>
          {data.mandates.length ? (
            <ul className="pg-grid pg-grid--wide" role="list">
              {data.mandates.map((m) => (
                <li key={m.id}>
                  <Card tone="muted">
                    <CardBody className="pg-stack pg-stack--tight">
                      <div className="pg-cluster pg-cluster--between">
                        <strong>{railLabel(m.rail, hi)}</strong>
                        <StatusChip tone={MANDATE_TONE[m.status] ?? 'neutral'} size="sm">{mandateStatus(m.status, hi)}</StatusChip>
                      </div>
                      <KeyValueList dense items={[
                        ...(m.policyNo ? [{ label: hi ? 'पॉलिसी' : 'Policy', value: <span className="pg-num">{m.policyNo}</span> }] : []),
                        { label: hi ? 'अधिकतम राशि' : 'Maximum per debit', value: <Amount paise={m.maxAmountPaise} locale={locale} /> },
                        ...(m.nextDebitAt ? [{ label: hi ? 'अगला डेबिट' : 'Next debit', value: `${formatDate(m.nextDebitAt, locale)} (${formatRelative(m.nextDebitAt, locale, now)})` }] : []),
                        ...(m.amountPaise != null ? [{ label: hi ? 'डेबिट राशि' : 'Amount', value: <Amount paise={m.amountPaise} locale={locale} /> }] : []),
                      ]} />
                      {m.status === 'active' && m.nextDebitAt ? <p className="pg-sample">{hi ? 'डेबिट से कम से कम 24 घंटे पहले हम आपको सूचित करते हैं।' : 'We notify you at least 24 hours before each debit.'}</p> : null}
                    </CardBody>
                  </Card>
                </li>
              ))}
            </ul>
          ) : <EmptyState compact title={hi ? 'कोई मैंडेट नहीं' : 'No mandates'} body={hi ? 'रिन्यूअल के समय आप ऑटो-डेबिट सेट कर सकते हैं।' : 'You can set up auto-debit when you renew.'} icon="bank" headingLevel={4} />}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={hi ? 'सत्यापित बैंक खाते' : 'Verified bank accounts'} icon="bank" level={3} />
        <CardBody>
          {data.accounts.length ? (
            <ul className="pg-list pg-list--divided" role="list">
              {data.accounts.map((a) => {
                const cooling = a.coolingOffUntil && Date.parse(a.coolingOffUntil) > now;
                return (
                  <li key={a.id} className="pg-cluster pg-cluster--between">
                    <span className="pg-stack pg-stack--tight">
                      <strong>{a.bankName}</strong>
                      <span className="pg-num pg-muted">•••• {a.accountLast4} · {a.holderName}</span>
                    </span>
                    {cooling ? <CoolingOffBadge changedAt={a.verifiedAt ?? a.coolingOffUntil!} until={a.coolingOffUntil!} now={now} locale={locale} />
                      : a.verifiedAt ? <VerifiedBadge date={a.verifiedAt} subject={hi ? 'बैंक खाता' : 'Bank account'} locale={locale} /> : <StatusChip tone="warning" size="sm">{hi ? 'सत्यापन लंबित' : 'Pending verification'}</StatusChip>}
                  </li>
                );
              })}
            </ul>
          ) : <EmptyState compact title={hi ? 'कोई बैंक खाता नहीं' : 'No bank accounts on file'} icon="bank" headingLevel={4} />}
          <p className="pg-sample" style={{ marginTop: 'var(--space-3)' }}>{hi ? 'नया खाता जोड़ने या बदलने पर अतिरिक्त सत्यापन और कूलिंग-ऑफ अवधि लागू होती है।' : 'Adding or changing an account needs extra verification and a short cooling-off period before we pay into it.'}</p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={hi ? 'भुगतान इतिहास' : 'Payment history'} icon="receipt" level={3} />
        <CardBody>
          {data.received.length ? (
            <DataTable
              caption={hi ? 'आपको मिले भुगतान' : 'Payments made to you'}
              rowKey={(r) => r.paymentNo}
              rows={data.received}
              columns={[
                { key: 'ref', header: hi ? 'संदर्भ' : 'Reference', rowHeader: true, render: (r) => <span className="pg-num">{r.claimNo ?? r.paymentNo}</span> },
                { key: 'purpose', header: hi ? 'कारण' : 'Purpose', render: (r) => purposeLabel(r.purpose, hi) },
                { key: 'amount', header: hi ? 'राशि' : 'Amount', align: 'end', render: (r) => <Amount paise={r.amountPaise + r.interestPaise} locale={locale} /> },
                { key: 'status', header: hi ? 'स्थिति' : 'Status', render: (r) => <StatusChip tone={PAY_TONE[r.status] ?? 'neutral'} size="sm">{payStatus(r.status, hi)}</StatusChip> },
                { key: 'when', header: hi ? 'तारीख' : 'Date', render: (r) => r.settledAt ? formatDate(r.settledAt, locale) : '—' },
              ]}
            />
          ) : <EmptyState compact title={hi ? 'अभी कोई भुगतान नहीं' : 'No payments yet'} icon="receipt" headingLevel={4} />}
        </CardBody>
      </Card>
    </div>
  );
}

function railLabel(r: string, hi: boolean) { return ({ upi_autopay: 'UPI AutoPay', enach: 'e-NACH', card: hi ? 'कार्ड' : 'Card', bima_asba: 'Bima-ASBA' } as Record<string, string>)[r] ?? r; }
function mandateStatus(s: string, hi: boolean) { return (hi ? { active: 'सक्रिय', paused: 'रुका', cancelled: 'रद्द', pending_authentication: 'प्रमाणीकरण लंबित', needs_approval: 'स्वीकृति चाहिए' } : { active: 'Active', paused: 'Paused', cancelled: 'Cancelled', pending_authentication: 'Pending authentication', needs_approval: 'Needs approval' } as Record<string, string>)[s] ?? s; }
function payStatus(s: string, hi: boolean) { return (hi ? { confirmed: 'भुगतान हुआ', instructed: 'भेजा गया', awaiting_release: 'जारी होना बाकी', failed: 'विफल', returned: 'वापस', unknown: 'जाँच जारी' } : { confirmed: 'Paid', instructed: 'Sent', awaiting_release: 'Awaiting release', failed: 'Failed', returned: 'Returned', unknown: 'Checking' } as Record<string, string>)[s] ?? s; }
function purposeLabel(p: string, hi: boolean) { return (hi ? { claim_settlement: 'क्लेम निपटान', interest: 'विलंब ब्याज', refund: 'रिफंड', ombudsman_award: 'लोकपाल आदेश', premium_refund: 'प्रीमियम रिफंड' } : { claim_settlement: 'Claim settlement', interest: 'Delay interest', refund: 'Refund', ombudsman_award: 'Ombudsman award', premium_refund: 'Premium refund' } as Record<string, string>)[p] ?? p; }
