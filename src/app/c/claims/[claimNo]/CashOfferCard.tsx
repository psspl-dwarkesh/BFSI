'use client';

// Motor cash settlement offer on the customer's claim page: the amount, how long it stands, what accepting means
// next to the network-garage route, and a confirm step. Expired, declined or unavailable offers show the reason.

import { useActionState } from 'react';
import { formatDateTime, type Locale } from '@/i18n/shared';
import type { CashOfferKind } from '@/server/domain/claims/cash-offer';
import { Alert } from '@/ui/Alert';
import { Amount } from '@/ui/Amount';
import { Button } from '@/ui/Button';
import { Card, CardBody, CardHeader } from '@/ui/Card';
import { Dialog } from '@/ui/Dialog';
import { Textarea } from '@/ui/Form';
import { StatusChip } from '@/ui/StatusChip';
import { SubmitButton } from '@/ui/SubmitButton';
import { acceptCashOfferAction, declineCashOfferAction } from './offer-actions';
import './bill/bill-lines.css';

export type CashOfferCardProps = {
  claimNo: string;
  locale: Locale;
  kind: CashOfferKind;
  reason: { en: string; hi: string } | null;
  amountPaise: number | null;
  validUntil: string | null;
  canAccept: boolean;
  canDecline: boolean;
};

const CLOSED_TONE: Partial<Record<CashOfferKind, 'good' | 'neutral' | 'warning'>> = { accepted: 'good', declined: 'neutral', expired: 'warning', ineligible: 'neutral', closed: 'neutral' };

export function CashOfferCard({ claimNo, locale, kind, reason, amountPaise, validUntil, canAccept, canDecline }: CashOfferCardProps) {
  const hi = locale === 'hi';
  const [acceptError, accept] = useActionState(acceptCashOfferAction, null);
  const [declineError, decline] = useActionState(declineCashOfferAction, null);
  const title = hi ? 'तुरंत नकद निपटान' : 'Instant cash settlement';
  const why = reason ? (hi ? reason.hi : reason.en) : null;

  if (kind === 'none') return null;
  if (kind !== 'open' && kind !== 'waiting_documents') {
    const label = { accepted: hi ? 'स्वीकार किया' : 'Accepted', declined: hi ? 'नहीं चुना' : 'Not chosen', expired: hi ? 'समाप्त' : 'Expired', ineligible: hi ? 'उपलब्ध नहीं' : 'Not available', closed: hi ? 'लागू नहीं' : 'No longer applies' }[kind];
    return (
      <Card>
        <CardHeader title={title} icon="rupee" actions={<StatusChip tone={CLOSED_TONE[kind] ?? 'neutral'} size="sm">{label}</StatusChip>} />
        <CardBody className="pg-stack pg-stack--tight">
          {amountPaise !== null && kind !== 'ineligible' ? <p className="pg-cluster"><span className="pg-muted">{hi ? 'ऑफ़र की राशि' : 'Offer amount'}</span><Amount paise={amountPaise} locale={locale} strong /></p> : null}
          {why ? <p className="pg-muted">{why}</p> : null}
        </CardBody>
      </Card>
    );
  }

  const amount = amountPaise ?? 0;
  return (
    <Card tone="accent">
      <CardHeader title={title} icon="rupee"
        subtitle={validUntil ? `${hi ? 'इस समय तक मान्य' : 'Valid until'} ${formatDateTime(validUntil, locale)}` : undefined}
        actions={<StatusChip tone="info" size="sm">{hi ? 'आपकी पसंद' : 'Your choice'}</StatusChip>} />
      <CardBody className="pg-stack">
        <p className="pg-cluster"><span className="pg-muted">{hi ? 'हम आपको दे सकते हैं' : 'We can pay you'}</span><Amount paise={amount} locale={locale} size="xl" strong /></p>
        <div className="co-routes">
          <section className="co-route co-route--cash" aria-labelledby={`co-cash-${claimNo}`}>
            <h4 id={`co-cash-${claimNo}`}>{hi ? 'अगर आप नकद लेते हैं' : 'If you take the cash'}</h4>
            <ul>
              <li>{hi ? 'वाहन किसी भी गैराज में ठीक कराएँ।' : 'Repair your vehicle at any garage you like.'}</li>
              <li>{hi ? 'राशि सीधे आपके बैंक खाते में आती है।' : 'The amount is paid straight to your bank account.'}</li>
              <li>{hi ? 'भुगतान के बाद क्लेम बंद हो जाता है। बाद में मरम्मत ज़्यादा महँगी निकले तो भी यही राशि रहेगी।' : 'The claim closes after payment. The amount stays the same even if the repair costs more.'}</li>
            </ul>
          </section>
          <section className="co-route" aria-labelledby={`co-garage-${claimNo}`}>
            <h4 id={`co-garage-${claimNo}`}>{hi ? 'अगर आप नेटवर्क गैराज चुनते हैं' : 'If you use a network garage'}</h4>
            <ul>
              <li>{hi ? 'गैराज अनुमान भेजता है और हम उसे मंज़ूर करते हैं।' : 'The garage sends an estimate and we approve it.'}</li>
              <li>{hi ? 'हम गैराज को सीधे भुगतान करते हैं। आप केवल अपना हिस्सा देते हैं, जैसे कटौती।' : 'We pay the garage directly. You pay only your share, such as the deductible.'}</li>
              <li>{hi ? 'इसमें ज़्यादा समय लगता है, पर असली मरम्मत खर्च के हिसाब से भुगतान होता है।' : 'It takes longer, but payment follows the actual repair cost.'}</li>
            </ul>
          </section>
        </div>
        {kind === 'waiting_documents' && why ? <Alert tone="info">{why}</Alert> : null}
        {acceptError ? <Alert tone="critical" role="alert">{acceptError}</Alert> : null}
        {declineError ? <Alert tone="critical" role="alert">{declineError}</Alert> : null}
        <div className="pg-actions">
          {canAccept ? (
            <Dialog triggerLabel={hi ? 'नकद स्वीकार करें' : 'Accept the cash'} triggerVariant="primary" triggerIcon="check" size="sm"
              title={hi ? 'नकद निपटान स्वीकार करें?' : 'Accept the cash settlement?'}
              description={hi ? 'स्वीकार करने पर यह राशि इस क्लेम का अंतिम निपटान होगी।' : 'Once you accept, this amount is the final settlement of this claim.'}>
              <form action={accept} className="pg-stack">
                <input type="hidden" name="claimNo" value={claimNo} />
                <p className="pg-cluster"><span className="pg-muted">{hi ? 'राशि' : 'Amount'}</span><Amount paise={amount} locale={locale} size="lg" strong /></p>
                <p className="pg-small pg-muted">{hi ? 'नेटवर्क गैराज का रास्ता बंद हो जाएगा। राशि आपके सत्यापित बैंक खाते में भेजी जाएगी।' : 'The network garage route ends. We send the amount to your verified bank account.'}</p>
                {acceptError ? <Alert tone="critical" role="alert">{acceptError}</Alert> : null}
                <div className="pg-actions">
                  <SubmitButton variant="primary" pendingLabel={hi ? 'स्वीकार हो रहा है…' : 'Accepting…'}>{hi ? 'हाँ, स्वीकार करें' : 'Yes, accept'}</SubmitButton>
                </div>
              </form>
            </Dialog>
          ) : (
            <Button type="button" variant="primary" icon="check" disabled>{hi ? 'नकद स्वीकार करें' : 'Accept the cash'}</Button>
          )}
          {canDecline ? (
            <Dialog triggerLabel={hi ? 'गैराज वाला रास्ता रखें' : 'Keep the garage route'} triggerVariant="secondary" size="sm"
              title={hi ? 'नकद ऑफ़र छोड़ें?' : 'Turn down the cash offer?'}
              description={hi ? 'आपका क्लेम नेटवर्क गैराज के ज़रिए सामान्य तरीके से आगे बढ़ेगा। यह ऑफ़र फिर नहीं मिलेगा।' : 'Your claim continues through a network garage as usual. This offer will not come back.'}>
              <form action={decline} className="pg-stack">
                <input type="hidden" name="claimNo" value={claimNo} />
                <Textarea name="reason" label={hi ? 'कोई वजह बताना चाहें' : 'Anything you want to tell us'} optional rows={2} maxLength={500} />
                {declineError ? <Alert tone="critical" role="alert">{declineError}</Alert> : null}
                <div className="pg-actions">
                  <SubmitButton variant="secondary" pendingLabel={hi ? 'सहेजा जा रहा है…' : 'Saving…'}>{hi ? 'हाँ, गैराज वाला रास्ता' : 'Yes, use a garage'}</SubmitButton>
                </div>
              </form>
            </Dialog>
          ) : null}
        </div>
      </CardBody>
    </Card>
  );
}
