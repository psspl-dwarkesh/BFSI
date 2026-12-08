// Renewal payment: the amount due now, the method, an optional auto-debit for next year, then pay and issue.
import { randomUUID } from 'node:crypto';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { formatDate, getLocale } from '@/i18n';
import { command } from '@/server/command';
import { openCheckout } from '@/server/domain/renewals/checkout';
import { requirePortal } from '@/server/portal';
import { Alert, Amount, ButtonLink, Card, CardBody, CardHeader, KeyValue, PageHeader, ProgressSteps, RenewalStatusChip } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';
import { checkoutSteps, methodLabel } from '../../copy';
import { PayForm } from './PayForm';
import '../../renew.css';

export const generateMetadata = async ({ params }: { params: Promise<{ renewalNo: string }> }) =>
  localTitle('Pay for your renewal', 'रिन्यूअल का भुगतान', (await params).renewalNo);
export const dynamic = 'force-dynamic';

export default async function RenewalPayPage({ params }: { params: Promise<{ renewalNo: string }> }) {
  const [{ renewalNo }, actor, locale] = await Promise.all([params, requirePortal('customer'), getLocale()]);
  const result = await command('renewal.open_checkout', (ctx) => openCheckout(ctx, decodeURIComponent(renewalNo)), { actor });
  const hi = locale === 'hi';
  const back = `/c/renew/${renewalNo}`;
  const crumbs = [{ label: hi ? 'रिन्यूअल' : 'Renewals', href: '/c/renew' }, { label: renewalNo, href: back }, { label: hi ? 'भुगतान' : 'Pay' }];
  if (!result.ok) {
    if (result.code === 'not_found' || result.code === 'forbidden') notFound();
    return (
      <div className="pg">
        <PageHeader title={hi ? 'भुगतान' : 'Pay'} breadcrumbs={crumbs} />
        <Alert tone="critical" role="alert" actions={<ButtonLink href={`${back}/pay`} size="sm" variant="secondary" icon="refresh">{hi ? 'फिर से कोशिश करें' : 'Try again'}</ButtonLink>}>{result.error}</Alert>
      </div>
    );
  }
  const v = result.data;
  const q = v.quote;
  const open = ['quote_viewed', 'in_progress', 'grace', 'payment_failed', 'payment_pending'].includes(v.status);
  const blocked = !v.canRenew || !q || !q.current || q.referralRequired || v.referral !== null || !open;

  let notice: ReactNode = null;
  if (v.status === 'issued' || v.status === 'paid') {
    notice = <Alert tone="success" title={hi ? 'इस रिन्यूअल का भुगतान हो चुका है' : 'This renewal is already paid'} actions={<ButtonLink href={`${back}/done`} size="sm">{hi ? 'रसीद देखें' : 'View receipt'}</ButtonLink>} />;
  } else if (blocked) {
    notice = (
      <Alert tone="warning" title={hi ? 'अभी भुगतान नहीं हो सकता' : 'Payment is not available right now'} actions={<ButtonLink href={back} size="sm" variant="secondary">{hi ? 'रिन्यूअल पर लौटें' : 'Back to the renewal'}</ButtonLink>}>
        {v.status === 'lapsed' ? (hi ? 'यह पॉलिसी लैप्स हो गई है। पुनः चालू करने का तरीका रिन्यूअल पेज पर है।' : 'This policy has lapsed. The renewal page explains how to reinstate it.')
          : v.status === 'referred' || v.referral || q?.referralRequired ? (hi ? 'एक अंडरराइटर इस रिन्यूअल की समीक्षा कर रहे हैं। निर्णय के बाद आप भुगतान कर सकेंगे।' : 'An underwriter is reviewing this renewal. You can pay once they have decided.')
            : (hi ? 'रिन्यूअल पेज पर स्थिति देखें।' : 'See the renewal page for its status.')}
      </Alert>
    );
  } else if (!v.reviewConfirmed) {
    notice = (
      <Alert tone="info" title={hi ? 'पहले अपनी जानकारी जाँचें' : 'Check your details first'} actions={<ButtonLink href={back} size="sm">{hi ? 'जानकारी जाँचें' : 'Check details'}</ButtonLink>}>
        {hi ? 'भुगतान से पहले सदस्य, नामित व्यक्ति और संपर्क की जानकारी की पुष्टि करें।' : 'Confirm your members, nominee and contact details before you pay.'}
      </Alert>
    );
  }

  return (
    <div className="pg">
      <PageHeader title={hi ? 'रिन्यूअल का भुगतान' : 'Pay for your renewal'} subtitle={`${v.plan} · ${v.policyNo}`}
        status={<RenewalStatusChip status={v.status} locale={locale} />} breadcrumbs={crumbs} />
      <ProgressSteps steps={checkoutSteps(hi)} current={2} locale={locale} label={hi ? 'रिन्यूअल के चरण' : 'Renewal steps'} />
      {notice}

      {q && !blocked && v.reviewConfirmed ? (
        <div className="cp-cols">
          <div className="pg-stack pg-stack--loose">
            {v.lastAttempt?.status === 'failed' && v.status === 'payment_failed' ? (
              <Alert tone="warning" title={hi ? 'पिछला भुगतान पूरा नहीं हुआ' : 'Your last payment did not go through'}>
                {hi ? `${methodLabel(v.lastAttempt.method, hi)} से किया गया भुगतान मंज़ूर नहीं हुआ। कोई प्रीमियम नहीं लिया गया। फिर से कोशिश करें या दूसरा तरीका चुनें।` : `The ${methodLabel(v.lastAttempt.method, hi)} payment was not approved. No premium was collected. Try again or choose another method.`}
              </Alert>
            ) : null}
            <Card>
              <CardHeader title={hi ? 'भुगतान करें' : 'Make the payment'} icon="card" />
              <CardBody>
                <PayForm renewalNo={v.renewalNo} quoteId={q.quoteId} amountPaise={q.amountDueNowPaise} defaultMethod={v.oneStep.method}
                  requestKey={randomUUID()} autoDebitAvailable={v.mandate === null} locale={locale} />
              </CardBody>
            </Card>
          </div>
          <aside className="cp-side">
            <Card tone="accent">
              <CardHeader title={hi ? 'आज देय' : 'Due today'} icon="rupee" level={3} />
              <CardBody className="pg-stack">
                <div className="rn-due">
                  <span className="rn-due__amount"><Amount paise={q.amountDueNowPaise} locale={locale} strong /></span>
                  {q.instalmentPaise ? <span className="pg-small pg-muted">{hi ? 'पहली किस्त। कुल प्रीमियम' : 'First instalment. Total premium'} <Amount paise={q.totalPaise} locale={locale} /></span> : null}
                </div>
                <KeyValue dense items={[
                  { label: hi ? 'नया कवर' : 'New cover', value: `${formatDate(v.newPeriod.start, locale)} ${hi ? 'से' : 'to'} ${formatDate(v.newPeriod.end, locale)}` },
                  ...(q.chosen.sumInsuredPaise ? [{ label: hi ? 'बीमा राशि' : 'Sum insured', value: <Amount paise={q.chosen.sumInsuredPaise} locale={locale} /> }] : []),
                  ...(q.idvPaise ? [{ label: hi ? 'बीमित मूल्य (IDV)' : 'Insured value (IDV)', value: <Amount paise={q.idvPaise} locale={locale} /> }] : []),
                  { label: hi ? 'कीमत मान्य' : 'Price valid until', value: formatDate(q.expiresAt, locale) },
                ]} />
                <div><ButtonLink href={back} size="sm" variant="link" icon="arrow-left">{hi ? 'कोटेशन पर लौटें' : 'Back to the quote'}</ButtonLink></div>
              </CardBody>
            </Card>
            {v.mandate ? (
              <Card tone="muted">
                <CardHeader title={hi ? 'ऑटो-डेबिट पहले से चालू है' : 'Auto-debit is already set up'} icon="bank" level={3} />
                <CardBody><p className="pg-small">{hi ? `मैंडेट ${v.mandate.ref} आपकी नई पॉलिसी पर भी लागू रहेगा।` : `Mandate ${v.mandate.ref} carries on to your new policy.`}</p></CardBody>
              </Card>
            ) : null}
          </aside>
        </div>
      ) : null}
    </div>
  );
}
