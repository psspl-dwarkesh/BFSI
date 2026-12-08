// Customer bill break-up for a hospital reimbursement claim: the lines of the final hospital bill, checked against
// the bill total and the claimed amount. Optional; a processor confirms the lines before they count for automation.
import { notFound } from 'next/navigation';
import { formatDateTime, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { billView } from '@/server/domain/claims/bill-entry';
import { Alert, Amount, ButtonLink, Card, CardBody, CardHeader, EmptyState, Icon, PageHeader, StatTile } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';
import { BillBreakupForm } from './BillBreakupForm';
import { SavedBillLines } from './SavedBillLines';

export const dynamic = 'force-dynamic';

export const generateMetadata = async ({ params }: { params: Promise<{ claimNo: string }> }) =>
  localTitle('Bill break-up', 'बिल का ब्यौरा', (await params).claimNo);

export default async function BillBreakupPage({ params }: { params: Promise<{ claimNo: string }> }) {
  const [{ claimNo }, actor, locale] = await Promise.all([params, requirePortal('customer'), getLocale()]);
  const view = actor.partyId ? await read((db) => billView(db, claimNo, { partyId: actor.partyId! })) : null;
  if (!view || view.claimType !== 'reimbursement') notFound();
  const hi = locale === 'hi';
  const title = hi ? 'बिल का ब्यौरा' : 'Bill break-up';
  const b = view.breakup;
  const confirmed = Boolean(b?.confirmedBy);
  const points: Array<[string, string]> = hi ? [
    ['हर शुल्क अलग से', 'कमरा, डॉक्टर, दवाइयाँ और जाँच, जैसा बिल पर छपा है।'],
    ['जोड़ बराबर हो', 'पंक्तियों का जोड़ बिल की कुल राशि के बराबर होना चाहिए।'],
    ['हमारी टीम जाँचती है', 'हम आपकी पंक्तियों को अंतिम बिल से मिलाते हैं। ज़रूरत हो तो हम उन्हें ठीक करते हैं।'],
  ] : [
    ['Each charge on its own line', 'Room, doctors, medicines and diagnostics, as printed on the bill.'],
    ['Lines add up to the bill', 'The lines must add up to the final bill total.'],
    ['Our team checks them', 'We match your lines with the final bill and correct them if needed.'],
  ];

  return (
    <div className="pg">
      <PageHeader title={title} subtitle={hi ? 'अपने अंतिम अस्पताल बिल की पंक्तियाँ भरें। इससे निपटान जल्दी होता है।' : 'Enter the lines of your final hospital bill. It helps us settle faster.'}
        breadcrumbs={[{ label: hi ? 'क्लेम' : 'Claims', href: '/c/claims' }, { label: claimNo, href: `/c/claims/${claimNo}` }, { label: title }]} />
      <section className="cp-kpis" aria-label={hi ? 'सारांश' : 'Summary'}>
        <StatTile icon="rupee" label={hi ? 'क्लेम राशि' : 'Claimed amount'} value={view.claimedPaise !== null ? <Amount paise={view.claimedPaise} locale={locale} size="lg" /> : (hi ? 'तय नहीं' : 'Not set')} />
        <StatTile icon="list" label={hi ? 'बिल की पंक्तियाँ' : 'Bill lines'} value={b?.lines.length ?? 0} />
        <StatTile icon="receipt" label={hi ? 'पंक्तियों का जोड़' : 'Lines total'} value={<Amount paise={view.totalPaise} locale={locale} size="lg" />} tone={view.mismatches.length ? 'warning' : undefined} />
      </section>
      <div className="cp-cols cp-cols--wide-side">
        <Card>
          <CardHeader title={hi ? 'अंतिम बिल की पंक्तियाँ' : 'Lines of the final bill'} icon="receipt"
            subtitle={b ? `${hi ? 'आख़िरी बार सहेजा' : 'Last saved'} ${formatDateTime(b.confirmedAt ?? b.enteredAt, locale)}` : undefined} />
          <CardBody className="pg-stack">
            {!view.hasFinalBill && !b ? (
              <EmptyState icon="upload" title={hi ? 'पहले अंतिम अस्पताल बिल अपलोड करें' : 'Upload your final hospital bill first'}
                body={hi ? 'बिल अपलोड होने के बाद आप उसकी पंक्तियाँ यहाँ भर सकते हैं।' : 'Once the bill is uploaded you can enter its lines here.'}
                action={<ButtonLink href={`/c/claims/${claimNo}/documents`} icon="upload">{hi ? 'दस्तावेज़ अपलोड करें' : 'Upload documents'}</ButtonLink>} />
            ) : confirmed && b ? (
              <>
                <Alert tone="success" title={hi ? 'हमारी टीम ने जाँच ली है' : 'Checked by our team'}>
                  {hi ? 'ये पंक्तियाँ अंतिम बिल से मिलाई जा चुकी हैं। कुछ गलत लगे तो हमें संदेश भेजें।' : 'These lines were matched with your final bill. If something looks wrong, send us a message.'}
                </Alert>
                <SavedBillLines lines={b.lines} locale={locale} caption={title} />
              </>
            ) : !view.customerCanEdit ? (
              b ? <SavedBillLines lines={b.lines} locale={locale} caption={title} />
                : <EmptyState icon="receipt" title={hi ? 'अब बदलाव नहीं हो सकता' : 'This can no longer change'} body={hi ? 'इस क्लेम पर निर्णय हो चुका है।' : 'This claim already has a decision.'} />
            ) : (
              <BillBreakupForm claimNo={claimNo} locale={locale} revision={b?.revision ?? 0} claimedPaise={view.claimedPaise}
                billTotalPaise={b?.billTotalPaise ?? view.finalBillPaise ?? view.claimedPaise}
                initial={(b?.lines ?? []).map((l) => ({ category: l.category, description: l.description, days: l.days, quantity: l.quantity, amountPaise: l.amountPaise, source: l.source }))} />
            )}
          </CardBody>
        </Card>
        <aside className="cp-side">
          <Card tone="muted">
            <CardHeader title={hi ? 'कैसे भरें' : 'How to fill this in'} icon="info" level={3} />
            <CardBody>
              <ul className="cp-points" role="list">
                {points.map(([label, body]) => (
                  <li key={label}><Icon name="check-circle" size={18} className="cp-points__icon" /><span className="cp-points__body"><span className="cp-points__title">{label}</span><span className="pg-small pg-muted">{body}</span></span></li>
                ))}
              </ul>
            </CardBody>
          </Card>
          {view.mismatches.length && !confirmed ? (
            <Alert tone="info" title={hi ? 'हम अंतर की जाँच करेंगे' : 'We will check a difference'}>
              {hi ? 'पंक्तियों का जोड़ आपकी क्लेम राशि या बिल की कुल राशि से अलग है। हमारी टीम इसे देखेगी।' : 'The lines total differs from your claimed amount or the bill total. Our team will look at it.'}
            </Alert>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
