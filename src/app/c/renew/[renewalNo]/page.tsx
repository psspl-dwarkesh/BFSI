// C10/C11 Renewal quote: why the premium changed (every explainer line), the choices the engine supports, cheaper
// alternatives, the pre-filled details to check, optional extras (never pre-selected), and the way to pay.
import { randomUUID } from 'node:crypto';
import { notFound } from 'next/navigation';
import { formatDate, formatDateTime, getLocale, type Locale } from '@/i18n';
import { command } from '@/server/command';
import { formatINR } from '@/server/core/money';
import { openCheckout, type CheckoutView } from '@/server/domain/renewals/checkout';
import { requirePortal } from '@/server/portal';
import { localTitle } from '@/app/c/_components/page-title';
import {
  Alert, Amount, ButtonLink, Card, CardBody, CardHeader, DataTable, EmptyState, Icon, KeyValue, OfferCard, PageHeader, ProgressSteps,
  RenewalStatusChip, StatTile,
} from '@/ui';
import { OneStepRenew } from '../OneStepRenew';
import { checkoutSteps, methodLabel, relationLabel } from '../copy';
import { ApplySuggestion, QuoteOptionsForm } from './QuoteOptionsForm';
import { ReviewConfirm } from './ReviewConfirm';
import '../renew.css';

export const generateMetadata = async ({ params }: { params: Promise<{ renewalNo: string }> }) =>
  localTitle('Renew your policy', 'अपनी पॉलिसी रिन्यू करें', (await params).renewalNo);
export const dynamic = 'force-dynamic';

export default async function RenewalQuotePage({ params }: { params: Promise<{ renewalNo: string }> }) {
  const [{ renewalNo }, actor, locale] = await Promise.all([params, requirePortal('customer'), getLocale()]);
  const result = await command('renewal.open_checkout', (ctx) => openCheckout(ctx, decodeURIComponent(renewalNo)), { actor });
  const hi = locale === 'hi';
  if (!result.ok) {
    if (result.code === 'not_found' || result.code === 'forbidden') notFound();
    return (
      <div className="pg">
        <PageHeader title={hi ? 'रिन्यूअल' : 'Renewal'} breadcrumbs={[{ label: hi ? 'रिन्यूअल' : 'Renewals', href: '/c/renew' }, { label: renewalNo }]} />
        <Alert tone="critical" role="alert" title={hi ? 'यह रिन्यूअल अभी नहीं खुल सका' : 'We could not open this renewal right now'}
          actions={<ButtonLink href={`/c/renew/${renewalNo}`} size="sm" variant="secondary" icon="refresh">{hi ? 'फिर से कोशिश करें' : 'Try again'}</ButtonLink>}>
          {result.error}
        </Alert>
      </div>
    );
  }
  const v = result.data;
  const q = v.quote;
  const payable = v.canRenew && q !== null && q.current && !q.referralRequired && !v.referral
    && ['quote_viewed', 'in_progress', 'grace', 'payment_failed', 'payment_pending', 'upcoming', 'notified'].includes(v.status);
  const chosen = q ? { sumInsuredPaise: q.chosen.sumInsuredPaise, deductiblePaise: q.chosen.deductiblePaise, addOns: q.chosen.addOns } : null;
  const step = v.status === 'issued' || v.status === 'paid' ? 3 : v.reviewConfirmed ? 2 : 0;
  const delta = q ? q.totalPaise - q.lastYearTotalPaise : 0;

  return (
    <div className="pg">
      <PageHeader
        title={hi ? `${v.plan} रिन्यू करें` : `Renew ${v.plan}`}
        subtitle={hi ? `पॉलिसी ${v.policyNo} · नया कवर ${formatDate(v.newPeriod.start, locale)} से ${formatDate(v.newPeriod.end, locale)} तक` : `Policy ${v.policyNo} · New cover ${formatDate(v.newPeriod.start, locale)} to ${formatDate(v.newPeriod.end, locale)}`}
        status={<RenewalStatusChip status={v.status} locale={locale} />}
        breadcrumbs={[{ label: hi ? 'रिन्यूअल' : 'Renewals', href: '/c/renew' }, { label: v.renewalNo }]}
        meta={<span className="pg-num">{v.renewalNo}</span>}
      />

      <ProgressSteps steps={checkoutSteps(hi)} current={step} locale={locale} label={hi ? 'रिन्यूअल के चरण' : 'Renewal steps'} />

      <StateBanner v={v} locale={locale} />

      {q ? (
        <section className="cp-kpis" aria-label={hi ? 'प्रीमियम का सारांश' : 'Premium summary'}>
          <StatTile icon="history" label={hi ? 'पिछले साल' : 'Last year'} value={<Amount paise={q.lastYearTotalPaise} locale={locale} size="lg" />} />
          <StatTile icon="rupee" label={hi ? 'इस साल' : 'This year'} value={<Amount paise={q.totalPaise} locale={locale} size="lg" strong />}
            hint={q.instalmentPaise ? (hi ? `पहली किस्त ${formatInr(q.amountDueNowPaise)}` : `First instalment ${formatInr(q.amountDueNowPaise)}`) : undefined} />
          <StatTile icon={delta > 0 ? 'trend-up' : delta < 0 ? 'trend-down' : 'minus'} label={hi ? 'बदलाव' : 'Change'}
            value={delta === 0 ? (hi ? 'कोई बदलाव नहीं' : 'No change') : <Amount paise={Math.abs(delta)} locale={locale} size="lg" sign={delta > 0 ? 'plus' : 'minus'} />}
            hint={delta === 0 ? undefined : `${q.changePercent > 0 ? '+' : ''}${q.changePercent}%`} />
          <StatTile icon="calendar" label={hi ? 'देय तारीख' : 'Due'} value={formatDate(v.dueDate, locale)}
            hint={q.current ? (hi ? `कीमत ${formatDate(q.expiresAt, locale)} तक मान्य` : `Price valid until ${formatDate(q.expiresAt, locale)}`) : (hi ? 'कीमत की अवधि खत्म' : 'Price has expired')} />
        </section>
      ) : null}

      <div className="cp-cols">
        <div className="pg-stack pg-stack--loose">
          {q ? <Explainer v={v} locale={locale} /> : v.canRenew && !['lapsed', 'issued', 'paid', 'declined', 'lost', 'ported_out', 'cancelled', 'reinstatement_in_progress'].includes(v.status) ? (
            <EmptyState title={hi ? 'कोटेशन अभी तैयार नहीं है' : 'Your quote is not ready yet'} icon="refresh"
              body={hi ? 'हम आपकी पॉलिसी का कोटेशन बना रहे हैं। थोड़ी देर में यह पेज फिर खोलें।' : 'We are preparing the quote for your policy. Open this page again in a moment.'} />
          ) : null}

          {payable && q && chosen ? (
            <Card>
              <CardHeader title={hi ? 'अपना कवर बदलें' : 'Change your cover'} icon="sliders" subtitle={hi ? 'कुछ भी पहले से नहीं चुना गया है। आप जो बदलें, उसी पर नया कोटेशन बनेगा।' : 'Nothing extra is pre-selected. A new quote is made only from what you change.'} />
              <CardBody>
                <QuoteOptionsForm renewalNo={v.renewalNo} locale={locale} line={v.line} sumInsuredChoices={v.options.sumInsured} deductibles={v.options.deductibles}
                  addOns={q.addOnMenu} chosen={chosen} />
              </CardBody>
            </Card>
          ) : null}

          {q && q.alternatives.length && payable ? (
            <Card>
              <CardHeader title={hi ? 'कम भुगतान के दूसरे तरीके' : 'Other ways to pay less'} icon="percent" level={3} />
              <CardBody>
                <ul className="rn-alts" role="list">
                  {q.alternatives.map((a) => (
                    <li key={`${a.kind}-${a.totalPaise}`}>
                      <span className="rn-alts__text"><strong>{hi ? a.label.hi : a.label.en}</strong><span className="pg-small pg-muted">{hi ? a.detail.hi : a.detail.en}</span></span>
                      <Amount paise={a.totalPaise} locale={locale} strong />
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          ) : null}

          {v.crossSell.visible && payable && chosen ? (
            <Card>
              <CardHeader title={hi ? 'आप चाहें तो जोड़ सकते हैं' : 'You may also want'} icon="sparkle" level={3}
                subtitle={hi ? 'ये वैकल्पिक हैं और तभी जुड़ते हैं जब आप चुनें।' : 'These are optional and are added only if you choose them.'} />
              <CardBody>
                <ul className="rn-offers" role="list">
                  {v.crossSell.suggestions.map((s) => (
                    <li key={s.code}>
                      <OfferCard locale={locale} icon={s.kind === 'other_line' ? (v.line === 'health' ? 'car' : 'heart-pulse') : s.kind === 'higher_sum_insured' ? 'shield-check' : 'plus'}
                        title={hi ? s.title.hi : s.title.en}
                        value={s.deltaPaise !== null ? <>+<Amount paise={s.deltaPaise} locale={locale} /> {hi ? 'कुल पर' : 'on the total'}</> : undefined}
                        description={hi ? s.detail.hi : s.detail.en}
                        why={hi ? 'यह आपकी मौजूदा पॉलिसी और इस साल के कोटेशन पर आधारित है। आपके स्वास्थ्य या क्लेम की जानकारी का इस्तेमाल नहीं होता।' : 'This is based on the cover you hold and this year\'s quote. Your health details and claims are not used.'}
                        actions={s.kind === 'add_on'
                          ? <ApplySuggestion renewalNo={v.renewalNo} locale={locale} chosen={chosen} addOn={s.code} label={hi ? 'कोटेशन में जोड़ें' : 'Add to my quote'} />
                          : s.kind === 'higher_sum_insured'
                            ? <ApplySuggestion renewalNo={v.renewalNo} locale={locale} chosen={chosen} sumInsuredPaise={Number(s.code.split(':')[1])} label={hi ? `${formatInr(Number(s.code.split(':')[1]))} चुनें` : `Choose ${formatInr(Number(s.code.split(':')[1]))}`} />
                            : <ButtonLink href="/c/assistant" size="sm" variant="secondary" icon="message">{hi ? 'इसके बारे में पूछें' : 'Ask about it'}</ButtonLink>} />
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          ) : null}

          {q && v.canRenew && !['lapsed', 'issued', 'paid', 'declined', 'lost', 'ported_out', 'cancelled'].includes(v.status) ? (
            <Card>
              <CardHeader title={hi ? 'अपनी जानकारी जाँचें' : 'Check your details'} icon="user-check"
                subtitle={hi ? 'यह आपकी मौजूदा पॉलिसी से लिया गया है। कुछ बदलना हो तो लिंक का इस्तेमाल करें।' : 'Taken from your current policy. Use the links to change anything.'} />
              <CardBody className="pg-stack pg-stack--loose">
                <Review v={v} locale={locale} />
                {payable ? <ReviewConfirm renewalNo={v.renewalNo} locale={locale} confirmed={v.reviewConfirmed} /> : null}
              </CardBody>
            </Card>
          ) : null}
        </div>

        <aside className="cp-side">
          {payable && q && v.oneStep.eligible ? (
            <Card tone="accent">
              <CardHeader title={hi ? 'तेज़ रास्ता' : 'The quick way'} icon="zap" level={3} />
              <CardBody className="pg-stack">
                <p className="pg-small">{hi ? `कुछ नहीं बदला? ${methodLabel(v.oneStep.method, hi)} से एक कदम में रिन्यू करें।` : `Nothing to change? Renew in one step with ${methodLabel(v.oneStep.method, hi)}.`}</p>
                <div><OneStepRenew renewalNo={v.renewalNo} quoteId={q.quoteId} amountPaise={q.amountDueNowPaise} method={v.oneStep.method} requestKey={randomUUID()} plan={v.plan} locale={locale} /></div>
              </CardBody>
            </Card>
          ) : null}

          {(v.riskClass === 'red' || v.riskClass === 'amber') && !['issued', 'paid'].includes(v.status) ? (
            <Card>
              <CardHeader title={hi ? 'आपकी मदद के लिए' : 'Someone to help you'} icon="user" level={3} />
              <CardBody className="pg-stack">
                <p>{v.specialist
                  ? (hi ? `${v.specialist} आपके रिन्यूअल में मदद करेंगे। वे आपसे संपर्क करेंगे, या आप सहायक से उन्हें संदेश भेज सकते हैं।` : `${v.specialist} will help you with this renewal. They will contact you, or you can message them through the assistant.`)
                  : (hi ? 'हमारी रिटेंशन टीम का एक विशेषज्ञ आपके रिन्यूअल में मदद करेगा।' : 'A specialist from our retention team will help you with this renewal.')}</p>
                <div><ButtonLink href="/c/assistant" size="sm" variant="secondary" icon="message">{hi ? 'संदेश भेजें' : 'Send a message'}</ButtonLink></div>
              </CardBody>
            </Card>
          ) : null}

          <Card>
            <CardHeader title={hi ? 'मुख्य तारीखें' : 'Key dates'} icon="calendar" level={3} />
            <CardBody>
              <dl className="cp-facts">
                <div><dt>{hi ? 'मौजूदा कवर समाप्त' : 'Current cover ends'}</dt><dd>{formatDate(v.periodEnd, locale)}</dd></div>
                <div><dt>{hi ? 'नया कवर' : 'New cover'}</dt><dd>{formatDate(v.newPeriod.start, locale)} {hi ? 'से' : 'to'} {formatDate(v.newPeriod.end, locale)}</dd></div>
                {v.grace ? <div><dt>{hi ? 'ग्रेस अवधि समाप्त' : 'Grace period ends'}</dt><dd>{formatDate(v.grace.endsOn, locale)}</dd></div> : null}
                {q ? <div><dt>{hi ? 'कीमत मान्य' : 'Price valid until'}</dt><dd>{formatDateTime(q.expiresAt, locale)}</dd></div> : null}
              </dl>
            </CardBody>
          </Card>

          <Card tone="muted">
            <CardHeader title={hi ? 'जो बना रहता है' : 'What you keep'} icon="shield-check" level={3} />
            <CardBody>
              <p className="pg-small">
                {v.line === 'health'
                  ? (hi ? `समय पर रिन्यू करने पर पूरी हो चुकी प्रतीक्षा अवधि और ${formatInr(v.bonus.cumulativeBonusPaise)} का संचित बोनस बना रहता है।` : `Renewing on time keeps the waiting periods you have served and your ${formatInr(v.bonus.cumulativeBonusPaise)} cumulative bonus.`)
                  : (hi ? `समय पर रिन्यू करने पर आपका ${v.bonus.ncbPercent}% नो-क्लेम बोनस आगे बढ़ता है और गाड़ी बिना रुकावट बीमित रहती है।` : `Renewing on time carries your ${v.bonus.ncbPercent}% no-claim bonus forward and keeps the vehicle insured without a gap.`)}
              </p>
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );

  function formatInr(paise: number) {
    return formatINR(paise, { locale });
  }
}

function StateBanner({ v, locale }: { v: CheckoutView; locale: Locale }) {
  const hi = locale === 'hi';
  const renewHref = `/c/renew/${v.renewalNo}`;
  if (v.status === 'issued' || v.status === 'paid') {
    return (
      <Alert tone="success" title={v.status === 'issued' ? (hi ? 'आपकी पॉलिसी रिन्यू हो गई है' : 'Your policy is renewed') : (hi ? 'भुगतान मिल गया' : 'Payment received')}
        actions={<ButtonLink href={`${renewHref}/done`} size="sm" variant="secondary">{hi ? 'रसीद देखें' : 'View receipt'}</ButtonLink>}>
        {v.status === 'issued' && v.newPolicyNo
          ? (hi ? `नई पॉलिसी ${v.newPolicyNo} जारी हो गई है।` : `New policy ${v.newPolicyNo} is issued.`)
          : (hi ? 'नई पॉलिसी बनने में सामान्य से ज़्यादा समय लग रहा है। आपका कवर जारी है। आपको कुछ नहीं करना है।' : 'Your new policy document is taking longer than usual. Your cover continues. You do not need to do anything.')}
      </Alert>
    );
  }
  if (v.status === 'lapsed') {
    return (
      <Alert tone="critical" title={hi ? 'यह पॉलिसी लैप्स हो गई है' : 'This policy has lapsed'}
        actions={<ButtonLink href={`/c/requests?kind=reinstatement&policy=${v.policyNo}`} size="sm" variant="secondary" icon="refresh">{hi ? 'पुनः चालू करने के लिए कहें' : 'Ask to reinstate'}</ButtonLink>}>
        <p>{hi ? `कवर ${formatDate(v.lapse?.lastDate ?? v.dueDate, locale)} को खत्म हुआ। अब इसे भुगतान से रिन्यू नहीं किया जा सकता।` : `Cover ended on ${formatDate(v.lapse?.lastDate ?? v.dueDate, locale)}. It can no longer be renewed by payment.`}</p>
        <ol className="pg-small">
          <li>{hi ? 'लैप्स के 90 दिनों के भीतर हमसे पुनः चालू करने के लिए कहें।' : 'Ask us to reinstate it within 90 days of the lapse.'}</li>
          <li>{v.line === 'health' ? (hi ? 'इस बीच हुए स्वास्थ्य बदलाव बताएँ।' : 'Tell us about any change in health since then.') : (hi ? 'वाहन का निरीक्षण करवाएँ।' : 'Have the vehicle inspected.')}</li>
          <li>{hi ? 'हमारी टीम मंज़ूरी देकर राशि बताएगी, फिर आप भुगतान करेंगे।' : 'Our team approves it and tells you the amount, then you pay.'}</li>
        </ol>
        {v.specialist ? <p className="pg-small">{hi ? `${v.specialist} आपकी मदद करेंगे।` : `${v.specialist} will help you.`}</p> : null}
      </Alert>
    );
  }
  if (v.status === 'reinstatement_in_progress') return <Alert tone="info" title={hi ? 'पुनः चालू करने का अनुरोध जारी है' : 'Reinstatement in progress'}>{hi ? 'हमारी टीम आपको अगला कदम बताएगी।' : 'Our team will tell you the next step.'}</Alert>;
  if (v.status === 'declined') return <Alert tone="critical" title={hi ? 'यह रिन्यूअल आगे नहीं बढ़ सकता' : 'This renewal cannot go ahead'}>{hi ? 'हमारे संदेश में कारण और आपके विकल्प दिए गए हैं, जिनमें शिकायत और पोर्टेबिलिटी शामिल हैं।' : 'Our message explains why and your options, including a complaint and moving your cover to another insurer.'}</Alert>;
  if (['lost', 'ported_out', 'cancelled'].includes(v.status)) return <Alert tone="info" title={hi ? 'यह रिन्यूअल बंद है' : 'This renewal is closed'}>{hi ? 'सवाल हो तो सहायक से पूछें।' : 'If you have a question, ask the assistant.'}</Alert>;
  if (v.status === 'referred' || v.referral || v.quote?.referralRequired) {
    return (
      <Alert tone="warning" title={hi ? 'एक अंडरराइटर इस रिन्यूअल की समीक्षा कर रहे हैं' : 'An underwriter is reviewing this renewal'}>
        {v.referral
          ? (hi ? `निर्णय ${formatDateTime(v.referral.dueAt, locale)} तक होगा। तब तक भुगतान नहीं लिया जाएगा। हम आपको बताएँगे।` : `They will decide by ${formatDateTime(v.referral.dueAt, locale)}. No payment is taken until then. We will tell you.`)
          : (hi ? 'निर्णय होने तक भुगतान नहीं लिया जाएगा। हम आपको बताएँगे।' : 'No payment is taken until they decide. We will tell you.')}
        {' '}{hi ? 'क्लेम के कारण रिन्यूअल कभी अस्वीकार नहीं होता।' : 'A renewal is never refused because of claims.'}
      </Alert>
    );
  }
  if (!v.canRenew) return <Alert tone="info">{hi ? 'आप यह रिन्यूअल देख सकते हैं, पर बदलाव या भुगतान पॉलिसीधारक ही कर सकते हैं।' : 'You can view this renewal, but only the policyholder can change or pay for it.'}</Alert>;
  if (v.lastAttempt?.status === 'failed' && v.status === 'payment_failed') {
    return (
      <Alert tone="warning" title={hi ? 'पिछला भुगतान पूरा नहीं हुआ' : 'Your last payment did not go through'}
        actions={v.reviewConfirmed ? <ButtonLink href={`${renewHref}/pay`} size="sm" variant="secondary">{hi ? 'फिर से भुगतान करें' : 'Try again'}</ButtonLink> : undefined}>
        {hi ? 'कोई प्रीमियम नहीं लिया गया। अगर बैंक में राशि कटी दिखे, तो वह अपने-आप वापस आ जाएगी।' : 'No premium was collected. If your bank shows a debit, it is reversed automatically.'}
      </Alert>
    );
  }
  if (v.grace) {
    return (
      <Alert tone="warning" title={hi ? `ग्रेस अवधि ${formatDate(v.grace.endsOn, locale)} तक` : `Grace period until ${formatDate(v.grace.endsOn, locale)}`}>
        {v.line === 'health'
          ? (hi ? 'आप अब भी रिन्यू कर सकते हैं और अपने निरंतरता लाभ रख सकते हैं। ग्रेस अवधि में शुरू हुए इलाज का क्लेम नहीं मिलता।' : 'You can still renew and keep your continuity benefits. Treatment that starts in the grace period is not covered.')
          : (hi ? 'आप अब भी रिन्यू कर सकते हैं। रिन्यू होने तक वाहन बीमित नहीं है।' : 'You can still renew. The vehicle is not insured until you do.')}
      </Alert>
    );
  }
  return null;
}

function Explainer({ v, locale }: { v: CheckoutView; locale: Locale }) {
  const hi = locale === 'hi';
  const q = v.quote!;
  return (
    <Card>
      <CardHeader title={hi ? 'आपका प्रीमियम क्यों बदला' : 'Why your premium changed'} icon="list"
        subtitle={hi ? 'पिछले साल और इस साल की हर पंक्ति, सरल शब्दों में।' : 'Every line of last year against this year, in plain words.'} />
      <CardBody className="pg-stack">
        <DataTable
          caption={hi ? 'प्रीमियम की तुलना' : 'Premium comparison'} captionHidden
          rowKey={(l) => l.code} rows={q.lines}
          columns={[
            { key: 'line', header: hi ? 'हिस्सा' : 'Part', rowHeader: true, render: (l) => <>{hi ? l.label.hi : l.label.en}<span className="rn-why">{hi ? l.explanation.hi : l.explanation.en}</span></> },
            { key: 'last', header: hi ? 'पिछले साल' : 'Last year', align: 'end', hideBelow: 'sm', render: (l) => <Amount paise={l.lastYearPaise} locale={locale} /> },
            { key: 'this', header: hi ? 'इस साल' : 'This year', align: 'end', render: (l) => <Amount paise={l.thisYearPaise} locale={locale} /> },
            { key: 'delta', header: hi ? 'बदलाव' : 'Change', align: 'end', render: (l) => l.deltaPaise === 0 ? <span className="pg-muted">0</span> : <Amount paise={Math.abs(l.deltaPaise)} locale={locale} sign={l.deltaPaise > 0 ? 'plus' : 'minus'} variant="muted" /> },
          ]}
          footer={
            <tr className="rn-total">
              <th scope="row">{hi ? 'कुल' : 'Total'}</th>
              <td className="ui-align-end ui-hide-below-sm"><Amount paise={q.lastYearTotalPaise} locale={locale} /></td>
              <td className="ui-align-end"><Amount paise={q.totalPaise} locale={locale} strong /></td>
              <td className="ui-align-end">{q.totalPaise === q.lastYearTotalPaise ? '0' : <Amount paise={Math.abs(q.totalPaise - q.lastYearTotalPaise)} locale={locale} sign={q.totalPaise > q.lastYearTotalPaise ? 'plus' : 'minus'} />}</td>
            </tr>
          }
        />
        {q.seniorCap.applies && q.seniorCap.breached ? (
          <Alert tone="info" compact>{hi ? `वरिष्ठ नागरिकों के लिए सालाना बढ़ोतरी ${q.seniorCap.capPercent}% तक सीमित है। अंडरराइटर इसकी जाँच करते हैं।` : `For senior citizens the yearly increase is limited to ${q.seniorCap.capPercent}%. An underwriter checks this.`}</Alert>
        ) : null}
        {q.instalmentPaise ? (
          <p className="pg-small pg-muted">{hi ? `आप किस्तों में भुगतान कर रहे हैं। आज देय: पहली किस्त।` : 'You pay in instalments. Due today: the first instalment.'}</p>
        ) : null}
        {v.line === 'health' ? <p className="pg-small pg-muted"><Icon name="info" size={14} /> {hi ? 'व्यक्तिगत स्वास्थ्य पॉलिसी में क्लेम से कीमत कभी नहीं बढ़ती।' : 'Claims never raise the price of an individual health policy.'}</p> : null}
      </CardBody>
    </Card>
  );
}

function Review({ v, locale }: { v: CheckoutView; locale: Locale }) {
  const hi = locale === 'hi';
  const r = v.review;
  const change = (href: string, text?: string) => <ButtonLink href={href} size="sm" variant="link" icon="edit">{text ?? (hi ? 'बदलें' : 'Change')}</ButtonLink>;
  return (
    <div className="rn-review">
      {v.line === 'health' ? (
        <section className="rn-review__block" aria-labelledby="rv-members">
          <div className="rn-review__head"><h3 id="rv-members" className="rn-review__title">{hi ? 'कवर किए गए सदस्य' : 'Members covered'}</h3>{change('/c/disclosures', hi ? 'स्वास्थ्य जानकारी अपडेट करें' : 'Update health details')}</div>
          {r.members.length ? (
            <ul className="pg-list pg-list--divided" role="list">
              {r.members.map((m) => (
                <li key={m.id} className="pg-stack pg-stack--tight">
                  <strong>{m.name}</strong>
                  <span className="pg-small pg-muted">{relationLabel(m.relation, hi)} · {hi ? 'जन्म' : 'Born'} {formatDate(m.dob, locale)} · {hi ? 'कवर शुरू' : 'Covered since'} {formatDate(m.coveredSince, locale)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="pg-small pg-muted">{hi ? 'इस पॉलिसी पर सदस्यों की सूची नहीं है।' : 'No members are listed on this policy.'}</p>}
        </section>
      ) : r.vehicle ? (
        <section className="rn-review__block" aria-labelledby="rv-vehicle">
          <div className="rn-review__head"><h3 id="rv-vehicle" className="rn-review__title">{hi ? 'वाहन' : 'Vehicle'}</h3>{change(`/c/requests?kind=correction&policy=${v.policyNo}`, hi ? 'सुधार के लिए कहें' : 'Ask for a correction')}</div>
          <KeyValue dense items={[
            ...(r.vehicle.registration ? [{ label: hi ? 'पंजीकरण' : 'Registration', value: <span className="pg-num">{r.vehicle.registration}</span> }] : []),
            ...(r.vehicle.makeModel ? [{ label: hi ? 'मेक और मॉडल' : 'Make and model', value: r.vehicle.makeModel }] : []),
            ...(r.vehicle.year ? [{ label: hi ? 'निर्माण वर्ष' : 'Year', value: r.vehicle.year }] : []),
            ...(r.vehicle.idvPaise ? [{ label: hi ? 'बीमित मूल्य (IDV)' : 'Insured value (IDV)', value: <Amount paise={r.vehicle.idvPaise} locale={locale} /> }] : []),
            { label: hi ? 'फाइनेंसर' : 'Financier', value: r.vehicle.financier ?? (hi ? 'कोई नहीं' : 'None') },
          ]} />
        </section>
      ) : null}

      <section className="rn-review__block" aria-labelledby="rv-nominees">
        <div className="rn-review__head"><h3 id="rv-nominees" className="rn-review__title">{hi ? 'नामित व्यक्ति' : 'Nominee'}</h3>{change(`/c/requests?kind=nominee&policy=${v.policyNo}`, hi ? 'बदलाव के लिए कहें' : 'Ask for a change')}</div>
        {r.nominees.length ? (
          <ul className="pg-list pg-list--divided" role="list">
            {r.nominees.map((n) => (
              <li key={`${n.name}-${n.relation}`} className="pg-cluster pg-cluster--between">
                <span className="pg-stack pg-stack--tight"><strong>{n.name}</strong><span className="pg-small pg-muted">{relationLabel(n.relation, hi)}</span></span>
                <span className="pg-num">{n.sharePercent}%</span>
              </li>
            ))}
          </ul>
        ) : <p className="pg-small pg-muted">{hi ? 'कोई नामित व्यक्ति दर्ज नहीं है।' : 'No nominee is recorded.'}</p>}
      </section>

      <section className="rn-review__block" aria-labelledby="rv-contact">
        <div className="rn-review__head"><h3 id="rv-contact" className="rn-review__title">{hi ? 'संपर्क' : 'Contact details'}</h3>{change(`/c/requests?kind=correction&policy=${v.policyNo}`)}</div>
        <KeyValue dense items={[
          { label: hi ? 'नाम' : 'Name', value: r.contact.name },
          { label: hi ? 'मोबाइल' : 'Mobile', value: r.contact.mobile ? <span className="pg-num">{r.contact.mobile}</span> : (hi ? 'दर्ज नहीं' : 'Not recorded') },
          { label: hi ? 'ईमेल' : 'Email', value: r.contact.email ?? (hi ? 'दर्ज नहीं' : 'Not recorded') },
          { label: hi ? 'पता' : 'Address', value: [r.contact.address, r.contact.city].filter(Boolean).join(', ') || (hi ? 'दर्ज नहीं' : 'Not recorded') },
        ]} />
      </section>
    </div>
  );
}
