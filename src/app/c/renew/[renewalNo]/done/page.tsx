// Renewal confirmation: the receipt and a link to the renewed policy (or, while issuance is delayed, the facts).
import { notFound, redirect } from 'next/navigation';
import { formatDate, formatDateTime, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { renewalConfirmation } from '@/server/domain/renewals/checkout';
import { requirePortal } from '@/server/portal';
import { Alert, Amount, ButtonLink, Card, CardBody, CardHeader, KeyValue, PageHeader, PrintButton, ProgressSteps, RenewalStatusChip } from '@/ui';
import { checkoutSteps, methodLabel } from '../../copy';
import { availableDocuments, loadPolicyDocumentData } from '@/server/documents/policy-documents';
import { localTitle } from '@/app/c/_components/page-title';
import { PolicyDocuments } from '../../../_components/PolicyDocuments';
import '../../renew.css';

export const generateMetadata = async ({ params }: { params: Promise<{ renewalNo: string }> }) =>
  localTitle('Renewal receipt', 'रिन्यूअल की रसीद', (await params).renewalNo);
export const dynamic = 'force-dynamic';

const RAIL: Record<string, string> = { upi_autopay: 'UPI AutoPay', enach: 'e-NACH', card: 'Card', bima_asba: 'Bima-ASBA' };

export default async function RenewalDonePage({ params }: { params: Promise<{ renewalNo: string }> }) {
  const [{ renewalNo }, actor, locale] = await Promise.all([params, requirePortal('customer'), getLocale()]);
  const c = actor.partyId ? await read((db) => renewalConfirmation(db, actor.partyId as string, decodeURIComponent(renewalNo))) : null;
  if (!c) notFound();
  const newPolicyNo = c.newPolicy?.policyNo ?? null;
  const documents = newPolicyNo && actor.partyId
    ? await read(async (db) => { const data = await loadPolicyDocumentData(db, actor.partyId as string, newPolicyNo); return data ? availableDocuments(data) : []; })
    : [];
  const hi = locale === 'hi';
  const back = `/c/renew/${c.renewalNo}`;
  if (!c.receipt && !c.failed) redirect(back);

  return (
    <div className="pg">
      <PageHeader
        title={c.newPolicy ? (hi ? 'आपकी पॉलिसी रिन्यू हो गई है' : 'Your policy is renewed') : c.receipt ? (hi ? 'भुगतान मिल गया' : 'Payment received') : (hi ? 'भुगतान पूरा नहीं हुआ' : 'The payment did not go through')}
        subtitle={`${c.plan} · ${c.oldPolicyNo}`}
        status={<RenewalStatusChip status={c.status} locale={locale} />}
        breadcrumbs={[{ label: hi ? 'रिन्यूअल' : 'Renewals', href: '/c/renew' }, { label: c.renewalNo, href: back }, { label: hi ? 'रसीद' : 'Receipt' }]}
        actions={c.receipt ? <span className="rn-noprint"><PrintButton label={hi ? 'रसीद प्रिंट करें' : 'Print receipt'} size="sm" /></span> : undefined}
      />
      <ProgressSteps steps={checkoutSteps(hi)} current={c.receipt ? 3 : 2} locale={locale} label={hi ? 'रिन्यूअल के चरण' : 'Renewal steps'} />

      {c.receipt && !c.newPolicy ? (
        <Alert tone="info" role="status" title={hi ? 'आपका भुगतान सुरक्षित है' : 'Your payment is safe'}>
          {hi ? 'नई पॉलिसी का दस्तावेज़ बनने में सामान्य से ज़्यादा समय लग रहा है। आपका कवर भुगतान के समय से जारी है। आपको कुछ नहीं करना है। तैयार होते ही हम आपको बताएँगे।'
            : 'Your new policy document is taking longer than usual. Your cover continues from the time you paid. You do not need to do anything. We will tell you as soon as it is ready.'}
        </Alert>
      ) : null}
      {c.failed ? (
        <Alert tone="critical" role="alert" title={hi ? 'भुगतान पूरा नहीं हुआ' : 'The payment did not go through'}
          actions={<ButtonLink href={`${back}/pay`} size="sm">{hi ? 'फिर से कोशिश करें' : 'Try again'}</ButtonLink>}>
          {hi ? 'कोई प्रीमियम नहीं लिया गया। अगर बैंक में राशि कटी दिखे, तो वह अपने-आप वापस आ जाएगी।' : 'No premium was collected. If your bank shows a debit, it is reversed automatically.'}
          {c.failed.reason ? <span className="pg-small pg-muted"> ({c.failed.reason})</span> : null}
        </Alert>
      ) : null}

      <div className="cp-cols">
        <div className="pg-stack pg-stack--loose">
          {c.receipt ? (
            <Card>
              <CardHeader title={hi ? 'रसीद' : 'Receipt'} icon="receipt" />
              <CardBody>
                <div className="rn-receipt">
                  <KeyValue columns={2} items={[
                    { label: hi ? 'रसीद नंबर' : 'Receipt number', value: <strong className="pg-num">{c.receipt.receiptNo}</strong> },
                    { label: hi ? 'राशि' : 'Amount', value: <Amount paise={c.receipt.amountPaise} locale={locale} strong /> },
                    { label: hi ? 'तरीका' : 'Method', value: methodLabel(c.receipt.method, hi) },
                    { label: hi ? 'भुगतान का समय' : 'Paid at', value: formatDateTime(c.receipt.paidAt, locale) },
                    { label: hi ? 'रिन्यूअल' : 'Renewal', value: <span className="pg-num">{c.renewalNo}</span> },
                    { label: hi ? 'पिछली पॉलिसी' : 'Previous policy', value: <span className="pg-num">{c.oldPolicyNo}</span> },
                  ]} />
                </div>
              </CardBody>
            </Card>
          ) : null}

          {c.newPolicy ? (
            <Card tone="accent">
              <CardHeader title={hi ? 'आपकी नई पॉलिसी' : 'Your new policy'} icon="shield-check"
                actions={<ButtonLink href={`/c/policies/${c.newPolicy.policyNo}`} size="sm" iconEnd="arrow-right">{hi ? 'पॉलिसी देखें' : 'View policy'}</ButtonLink>} />
              <CardBody>
                <KeyValue columns={2} items={[
                  { label: hi ? 'पॉलिसी नंबर' : 'Policy number', value: <strong className="pg-num">{c.newPolicy.policyNo}</strong> },
                  { label: hi ? 'कवर की अवधि' : 'Cover period', value: `${formatDate(c.newPolicy.periodStart, locale)} ${hi ? 'से' : 'to'} ${formatDate(c.newPolicy.periodEnd, locale)}` },
                  { label: c.line === 'health' ? (hi ? 'बीमा राशि' : 'Sum insured') : (hi ? 'बीमित मूल्य (IDV)' : 'Insured value (IDV)'), value: <Amount paise={c.newPolicy.sumInsuredPaise} locale={locale} /> },
                  { label: hi ? 'प्रीमियम' : 'Premium', value: <Amount paise={c.newPolicy.premiumPaise} locale={locale} /> },
                ]} />
              </CardBody>
            </Card>
          ) : null}

          {c.newPolicy && documents.length ? (
            <Card>
              <CardHeader title={hi ? 'आपके पॉलिसी दस्तावेज़' : 'Your policy documents'} icon="file-text" />
              <CardBody>
                <PolicyDocuments policyNo={c.newPolicy.policyNo} kinds={documents} locale={locale} />
              </CardBody>
            </Card>
          ) : null}
        </div>

        <aside className="cp-side">
          {c.mandate ? (
            <Card>
              <CardHeader title={hi ? 'ऑटो-डेबिट' : 'Auto-debit'} icon="bank" level={3} />
              <CardBody className="pg-stack">
                <KeyValue dense items={[
                  { label: hi ? 'मैंडेट' : 'Mandate', value: <span className="pg-num">{c.mandate.ref}</span> },
                  { label: hi ? 'तरीका' : 'Rail', value: RAIL[c.mandate.rail] ?? c.mandate.rail },
                  { label: hi ? 'हर कटौती की सीमा' : 'Maximum per debit', value: <Amount paise={c.mandate.maxAmountPaise} locale={locale} /> },
                  ...(c.mandate.nextDebitAt ? [{ label: hi ? 'अगली योजनाबद्ध कटौती' : 'Next planned debit', value: formatDate(c.mandate.nextDebitAt, locale) }] : []),
                ]} />
                <p className="pg-small pg-muted">{hi ? 'हर कटौती से कम से कम 24 घंटे पहले हम आपको बताएँगे।' : 'We tell you at least 24 hours before each debit.'}</p>
                {c.mandate.status === 'needs_approval' ? <Alert tone="warning" compact>{hi ? 'यह सीमा ₹1,00,000 से ज़्यादा है, इसलिए हर कटौती आपकी मंज़ूरी से होगी।' : 'This limit is above ₹1,00,000, so each debit needs your approval.'}</Alert> : null}
              </CardBody>
            </Card>
          ) : null}
          <Card tone="muted">
            <CardHeader title={hi ? 'आगे क्या' : 'What happens next'} icon="info" level={3} />
            <CardBody>
              <ul className="cp-points" role="list">
                <li><span className="cp-points__body"><span className="cp-points__title">{hi ? 'सब कुछ ऐप में' : 'Everything in the app'}</span><span className="pg-small pg-muted">{hi ? 'नई पॉलिसी का कवर, सदस्य और नामित व्यक्ति आपकी पॉलिसी के पेज पर हैं। रसीद यहाँ और भुगतान पेज पर है।' : 'Your new cover, members and nominee are on the policy page. This receipt is here and on the payments page.'}</span></span></li>
                <li><span className="cp-points__body"><span className="cp-points__title">{hi ? '30 दिन की फ़्री-लुक अवधि' : '30-day free look'}</span><span className="pg-small pg-muted">{hi ? 'नई शर्तें ठीक न लगें तो आप रद्द कर सकते हैं। रिफ़ंड 7 दिन में मिलता है।' : 'If the renewed terms do not suit you, you can cancel. The refund is paid within 7 days.'}</span></span></li>
              </ul>
              <div className="rn-noprint"><ButtonLink href="/c/payments" size="sm" variant="secondary">{hi ? 'सभी भुगतान देखें' : 'All payments'}</ButtonLink></div>
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
