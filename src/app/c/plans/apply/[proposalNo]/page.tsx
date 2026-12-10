// An application in progress: the price and how it is worked out, the choices, the key facts, the questions and
// consent, and where it stands (with an underwriter, ready to pay, paid, issued, declined or cancelled).
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { formatDate, formatDateTime, getLocale } from '@/i18n';
import type { Locale } from '@/i18n/shared';
import { isoDate } from '@/server/clock';
import { read } from '@/server/command';
import { formatINR } from '@/server/core/money';
import { HEALTH_QUESTIONS, MOTOR_QUESTIONS } from '@/server/domain/sales/underwriting';
import { requirePortal } from '@/server/portal';
import { customerProposal, type ProposalView } from '@/server/read/plans';
import { Alert, Amount, ButtonLink, Card, CardBody, CardHeader, DataTable, KeyValue, PageHeader, ProgressSteps, StatusChip } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';
import { methodLabel } from '@/app/c/renew/copy';
import { monthsText } from '../../_components/Benefits';
import { PROPOSAL_STATUS, buySteps, relationText, statusLabel, stepFor, t } from '../../copy';
import { CancelForm, ChoicesForm, DeclareForm, RefreshForm, RetryIssuanceForm } from './ApplyForms';
import '../../plans.css';

export const generateMetadata = async ({ params }: { params: Promise<{ proposalNo: string }> }) =>
  localTitle('Your application', 'आपका आवेदन', (await params).proposalNo);
export const dynamic = 'force-dynamic';

export default async function ApplicationPage({ params }: { params: Promise<{ proposalNo: string }> }) {
  const [{ proposalNo }, actor, locale] = await Promise.all([params, requirePortal('customer'), getLocale()]);
  const { v, today } = await read(async (db, at) => ({ v: await customerProposal(db, actor, decodeURIComponent(proposalNo), at), today: isoDate(at) }));
  if (!v) notFound();
  const hi = locale === 'hi';
  const q = v.quote;
  const base = `/c/plans/apply/${v.proposalNo}`;

  return (
    <div className="pg">
      <PageHeader
        title={t(v.planName, hi)}
        subtitle={<>{hi ? 'आवेदन' : 'Application'} <span className="pg-num">{v.proposalNo}</span> · {hi ? 'शुरू' : 'Started'} {formatDate(v.createdAt, locale)}</>}
        status={<StatusChip tone={PROPOSAL_STATUS[v.status]?.tone ?? 'neutral'}>{statusLabel(v.status, hi)}</StatusChip>}
        breadcrumbs={[{ label: hi ? 'प्लान' : 'Plans', href: '/c/plans' }, { label: v.proposalNo }]}
      />
      {v.status !== 'cancelled' && v.status !== 'declined'
        ? <ProgressSteps steps={buySteps(hi)} current={stepFor(v.status)} locale={locale} label={hi ? 'प्लान खरीदने के चरण' : 'Steps to buy a plan'} />
        : null}

      <StatusNotice v={v} locale={locale} base={base} />

      <div className="cp-cols">
        <div className="pg-stack pg-stack--loose">
          {q ? <QuoteCard v={v} locale={locale} today={today} /> : null}

          {v.can.changeChoices && v.plan ? (
            <Card>
              <CardHeader title={hi ? 'अपने विकल्प बदलें' : 'Change your options'} icon="edit"
                subtitle={v.declaredAt ? (hi ? 'विकल्प बदलने पर आपको सवालों के जवाब फिर से देने होंगे।' : 'If you change your options, you answer the questions again.') : undefined} />
              <CardBody>
                <ChoicesForm proposalNo={v.proposalNo} line={v.line} locale={locale}
                  sumInsuredOptions={v.plan.line === 'health' ? v.plan.sumInsuredOptionsPaise : []}
                  deductibleOptions={v.plan.line === 'health' ? v.plan.deductibleOptionsPaise : v.plan.voluntaryDeductibleOptionsPaise}
                  addOns={v.addOnMenu} chosen={v.options} />
              </CardBody>
            </Card>
          ) : null}

          {v.can.answer && q ? (
            <>
              <KeyFacts v={v} locale={locale} />
              <Card>
                <CardHeader title={hi ? 'कुछ सवाल' : 'A few questions'} icon="help"
                  subtitle={hi ? 'सच और पूरा जवाब दें। जवाब देखकर हम तुरंत बताएँगे कि आप भुगतान कर सकते हैं या एक अंडरराइटर देखेंगे।' : 'Answer truly and fully. We tell you straight away whether you can pay or an underwriter takes a look.'} />
                <CardBody>
                  <DeclareForm proposalNo={v.proposalNo} quoteId={q.id} line={v.line} locale={locale}
                    questions={(v.line === 'health' ? HEALTH_QUESTIONS : MOTOR_QUESTIONS).map((x) => ({ key: x.key, text: x.text }))}
                    members={v.members.map((m) => ({ index: m.index, name: m.name }))} />
                </CardBody>
              </Card>
            </>
          ) : null}

          {v.declarations && v.declaredAt ? <Answers v={v} locale={locale} /> : null}
        </div>

        <aside className="cp-side">
          <Summary v={v} locale={locale} />
          {v.can.cancel ? (
            <Card tone="muted">
              <CardHeader title={hi ? 'अब नहीं चाहिए?' : 'Changed your mind?'} icon="x" level={3} />
              <CardBody><CancelForm proposalNo={v.proposalNo} locale={locale} /></CardBody>
            </Card>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function StatusNotice({ v, locale, base }: { v: ProposalView; locale: Locale; base: string }) {
  const hi = locale === 'hi';
  const q = v.quote;
  if (v.can.refresh) {
    return (
      <Alert tone="warning" title={hi ? 'यह कीमत अब मान्य नहीं है' : 'This price has expired'}
        actions={<RefreshForm proposalNo={v.proposalNo} locale={locale} />}>
        {hi ? 'कीमत कुछ दिनों के लिए ही मान्य रहती है। आज की कीमत लें, जाँचें, फिर आगे बढ़ें।' : 'A price holds for a few days only. Get today\'s price, check it, then continue.'}
      </Alert>
    );
  }
  switch (v.status) {
    case 'quoted':
      return (
        <Alert tone="info" title={hi ? 'आपकी कीमत तैयार है' : 'Your price is ready'}>
          {hi ? 'नीचे कीमत का हिसाब और मुख्य बातें देखें, फिर कुछ सवालों के जवाब दें।' : 'Check how the price is worked out and the key facts below, then answer a few questions.'}
          {q ? <> {hi ? `कीमत ${formatDate(q.expiresAt, locale)} तक मान्य है।` : `The price holds until ${formatDate(q.expiresAt, locale)}.`}</> : null}
        </Alert>
      );
    case 'referred':
      return (
        <Alert tone="info" title={hi ? 'एक अंडरराइटर आपका आवेदन देख रहे हैं' : 'An underwriter is looking at your application'}>
          <p>{hi ? 'आपके जवाबों में कुछ ऐसी बातें हैं जिन्हें एक व्यक्ति देखता है। सिस्टम अपने-आप मना नहीं करता।' : 'Your answers include something a person looks at. The system never turns an application down by itself.'}</p>
          {v.referral?.reasons.length ? <ul className="pl-list">{v.referral.reasons.map((r) => <li key={r.code}>{t(r.text, hi)}</li>)}</ul> : null}
          <p>
            {v.referral?.dueAt
              ? (hi ? `हम ${formatDateTime(v.referral.dueAt, locale)} तक बताएँगे। आपको अभी कुछ नहीं करना है।` : `We will tell you by ${formatDateTime(v.referral.dueAt, locale)}. You do not need to do anything now.`)
              : (hi ? 'निर्णय होते ही हम बताएँगे। आपको अभी कुछ नहीं करना है।' : 'We will tell you as soon as they decide. You do not need to do anything now.')}
          </p>
        </Alert>
      );
    case 'accepted':
      return (
        <Alert tone="success" title={hi ? 'आप भुगतान कर सकते हैं' : 'You can pay now'}
          actions={v.can.pay ? <ButtonLink href={`${base}/pay`} size="sm" variant="primary" icon="lock">{hi ? 'भुगतान करें' : 'Pay now'}</ButtonLink> : undefined}>
          {v.decision?.byPerson
            ? (v.decision.loadingPercent > 0
              ? (hi ? `हमारे अंडरराइटर ने आपका आवेदन ${v.decision.loadingPercent}% अतिरिक्त प्रीमियम के साथ स्वीकार किया है। नीचे की कीमत में यह शामिल है।` : `Our underwriter accepted your application with a ${v.decision.loadingPercent}% extra premium. The price below includes it.`)
              : (hi ? 'हमारे अंडरराइटर ने आपका आवेदन स्वीकार कर लिया है।' : 'Our underwriter accepted your application.'))
            : (hi ? 'आपके जवाब जाँच लिए गए हैं।' : 'Your answers are checked.')}
        </Alert>
      );
    case 'payment_failed':
      return (
        <Alert tone="warning" title={hi ? 'पिछला भुगतान पूरा नहीं हुआ' : 'Your last payment did not go through'}
          actions={v.can.pay ? <ButtonLink href={`${base}/pay`} size="sm" variant="primary" icon="lock">{hi ? 'फिर से भुगतान करें' : 'Try the payment again'}</ButtonLink> : undefined}>
          {hi ? 'कोई प्रीमियम नहीं लिया गया। फिर से कोशिश करें या दूसरा तरीका चुनें।' : 'No premium was collected. Try again or choose another method.'}
          {v.lastAttempt ? <> ({methodLabel(v.lastAttempt.method, hi)})</> : null}
        </Alert>
      );
    case 'paid':
      return (
        <Alert tone="info" title={hi ? 'भुगतान मिल गया, पॉलिसी बन रही है' : 'Payment received, your policy is on its way'}
          actions={<ButtonLink href={`${base}/done`} size="sm">{hi ? 'रसीद देखें' : 'View receipt'}</ButtonLink>}>
          <p>{hi ? 'आपका भुगतान सुरक्षित है। पॉलिसी बनने में सामान्य से ज़्यादा समय लग रहा है। तैयार होते ही हम आपको बताएँगे।' : 'Your payment is safe. The policy is taking longer than usual. We will tell you as soon as it is ready.'}</p>
          <RetryIssuanceForm proposalNo={v.proposalNo} locale={locale} />
        </Alert>
      );
    case 'issued':
      return (
        <Alert tone="success" title={hi ? 'आपकी पॉलिसी जारी हो गई है' : 'Your policy is issued'}
          actions={<ButtonLink href={`${base}/done`} size="sm" variant="primary" iconEnd="arrow-right">{hi ? 'पॉलिसी और दस्तावेज़' : 'Policy and documents'}</ButtonLink>}>
          {v.policy ? <>{hi ? 'पॉलिसी नंबर ' : 'Policy number '}<span className="pg-num">{v.policy.policyNo}</span>.</> : null}
        </Alert>
      );
    case 'declined':
      return (
        <Alert tone="warning" title={hi ? 'हम यह प्लान नहीं दे सकते' : 'We cannot offer this plan'}
          actions={<><ButtonLink href="/c/grievances" size="sm" variant="secondary" icon="gavel">{hi ? 'फिर से देखने को कहें' : 'Ask us to look again'}</ButtonLink><ButtonLink href="/c/plans/compare" size="sm" variant="link">{hi ? 'दूसरे प्लान देखें' : 'See other plans'}</ButtonLink></>}>
          <p>{hi ? 'हमारे अंडरराइटर ने यह कारण दिया है:' : 'Our underwriter gave this reason:'}</p>
          {v.decision?.note ? <blockquote lang="en" className="pg-small">{v.decision.note}</blockquote> : null}
          <p className="pg-small">{hi ? 'कोई भुगतान नहीं लिया गया है।' : 'No payment was taken.'}</p>
        </Alert>
      );
    case 'cancelled':
      return (
        <Alert tone="info" title={hi ? 'आपने यह आवेदन रद्द किया' : 'You cancelled this application'}
          actions={<ButtonLink href="/c/plans" size="sm">{hi ? 'प्लान देखें' : 'See plans'}</ButtonLink>}>
          {hi ? 'कोई भुगतान नहीं हुआ था।' : 'Nothing was paid.'}
        </Alert>
      );
    default:
      return null;
  }
}

function QuoteCard({ v, locale, today }: { v: ProposalView; locale: Locale; today: string }) {
  const hi = locale === 'hi';
  const q = v.quote!;
  return (
    <Card>
      <CardHeader title={hi ? 'आपकी कीमत' : 'Your price'} icon="rupee"
        subtitle={hi ? 'हर हिस्सा, आसान शब्दों में।' : 'Every part of it, in plain words.'} />
      <CardBody className="pg-stack">
        <DataTable
          caption={hi ? 'कीमत का हिसाब' : 'How the price is worked out'} captionHidden
          rowKey={(l) => l.code} rows={q.lines}
          columns={[
            { key: 'part', header: hi ? 'हिस्सा' : 'Part', rowHeader: true, render: (l) => <>{t(l.label, hi)}<span className="pl-why">{t(l.explanation, hi)}</span></> },
            { key: 'amount', header: hi ? 'राशि' : 'Amount', align: 'end', render: (l) => l.amountPaise < 0
              ? <Amount paise={Math.abs(l.amountPaise)} locale={locale} sign="minus" variant="deduction" srPrefix={hi ? 'घटाया' : 'less'} />
              : <Amount paise={l.amountPaise} locale={locale} /> },
          ]}
          footer={
            <tr className="pl-total">
              <th scope="row">{hi ? 'कुल सालाना कीमत' : 'Total for the year'}</th>
              <td className="ui-align-end"><Amount paise={q.totalPaise} locale={locale} strong /></td>
            </tr>
          }
        />
        <KeyValue dense columns={2} items={[
          { label: v.line === 'health' ? (hi ? 'बीमा राशि' : 'Sum insured') : v.plan?.line === 'motor' && v.plan.cover === 'third_party' ? (hi ? 'दूसरों की संपत्ति का कवर' : 'Cover for others\' property') : (hi ? 'बीमित मूल्य (IDV)' : 'Insured value (IDV)'),
            value: <Amount paise={q.coverPaise} locale={locale} /> },
          ...(v.policy ? [] : [{ label: hi ? 'कवर शुरू' : 'Cover starts', value: q.startDay && q.startDay > today ? formatDate(q.startDay, locale) : (hi ? 'भुगतान वाले दिन से' : 'From the day you pay') }]),
          { label: hi ? 'कीमत मान्य' : 'Price holds until', value: q.current ? formatDate(q.expiresAt, locale) : (hi ? 'समाप्त' : 'Expired') },
          ...(v.line === 'motor' && q.ncbPercent ? [{ label: hi ? 'नो-क्लेम बोनस' : 'No-claim bonus', value: `${q.ncbPercent}%` }] : []),
        ]} />
      </CardBody>
    </Card>
  );
}

/** The customer information sheet: the facts to read before agreeing. */
function KeyFacts({ v, locale }: { v: ProposalView; locale: Locale }) {
  const hi = locale === 'hi';
  const f = v.facts?.facts;
  const q = v.quote!;
  const inr = (p: number) => formatINR(p, { locale });
  const items: Array<{ label: string; value: ReactNode }> = [
    { label: hi ? 'प्लान' : 'Plan', value: t(v.planName, hi) },
    { label: hi ? 'सालाना कीमत' : 'Price for the year', value: <Amount paise={q.totalPaise} locale={locale} /> },
  ];
  if (f?.line === 'health') {
    items.push(
      { label: hi ? 'बीमा राशि' : 'Sum insured', value: <Amount paise={q.coverPaise} locale={locale} /> },
      { label: hi ? 'कमरे का किराया' : 'Room rent', value: v.options.addOns.includes('room_rent_waiver') ? (hi ? 'कोई सीमा नहीं (ऐड-ऑन)' : 'No limit (add-on)') : (hi ? `बीमा राशि का ${f.roomRentPercentPerDay}% प्रति दिन तक (${inr(Math.round(q.coverPaise * f.roomRentPercentPerDay / 100))})` : `Up to ${f.roomRentPercentPerDay}% of sum insured a day (${inr(Math.round(q.coverPaise * f.roomRentPercentPerDay / 100))})`) },
      { label: hi ? 'सह-भुगतान' : 'Co-pay', value: f.copayPercent ? (hi ? `हर क्लेम का ${f.copayPercent}%` : `${f.copayPercent}% of each claim`) : (hi ? `कोई नहीं; ${f.seniorCopay.fromAge} साल से ${f.seniorCopay.percent}%` : `None; ${f.seniorCopay.percent}% from age ${f.seniorCopay.fromAge}`) },
      { label: hi ? 'कटौती योग्य राशि' : 'Deductible', value: v.options.deductiblePaise ? inr(v.options.deductiblePaise) : (hi ? 'कोई नहीं' : 'None') },
      { label: hi ? 'प्रतीक्षा अवधि' : 'Waiting periods', value: hi
        ? `बीमारी ${f.waiting.initialDays} दिन; कुछ बीमारियाँ ${monthsText(f.waiting.specificMonths, hi)}; पहले से मौजूद बीमारी ${monthsText(f.waiting.pedMonths, hi)}`
        : `Illness ${f.waiting.initialDays} days; some illnesses ${monthsText(f.waiting.specificMonths, hi)}; conditions you already have ${monthsText(f.waiting.pedMonths, hi)}` },
      { label: hi ? 'फ़्री लुक' : 'Free look', value: hi ? 'पॉलिसी मिलने के 30 दिन के भीतर रद्द करें, तो प्रीमियम वापस' : 'Cancel within 30 days of getting the policy for a refund' },
      { label: hi ? 'ग्रेस अवधि' : 'Grace period', value: hi ? `रिन्यू करने के लिए समाप्ति के बाद ${f.graceDays} दिन` : `${f.graceDays} days after the end date to renew` },
    );
  } else if (f?.line === 'motor') {
    items.push(
      { label: f.ownDamage ? (hi ? 'बीमित मूल्य (IDV)' : 'Insured value (IDV)') : (hi ? 'दूसरों की संपत्ति का कवर' : 'Cover for others\' property'), value: <Amount paise={q.coverPaise} locale={locale} /> },
      { label: hi ? 'अनिवार्य कटौती' : 'Compulsory deductible', value: f.ownDamage ? (hi ? `1,500 cc तक ${inr(f.compulsoryDeductible.upTo1500ccPaise)}, ऊपर ${inr(f.compulsoryDeductible.above1500ccPaise)}` : `${inr(f.compulsoryDeductible.upTo1500ccPaise)} up to 1,500 cc, ${inr(f.compulsoryDeductible.above1500ccPaise)} above`) : (hi ? 'लागू नहीं' : 'Does not apply') },
      { label: hi ? 'आपकी चुनी कटौती' : 'Voluntary deductible', value: v.options.deductiblePaise ? inr(v.options.deductiblePaise) : (hi ? 'कोई नहीं' : 'None') },
      { label: hi ? 'नो-क्लेम बोनस' : 'No-claim bonus', value: f.ncbApplies ? (hi ? `बिना क्लेम के साल पर बढ़ता है; समाप्ति के ${f.ncbRetentionDays} दिन के भीतर रिन्यू करने पर बना रहता है` : `Grows with each claim-free year; kept if you renew within ${f.ncbRetentionDays} days of the end date`) : (hi ? 'लागू नहीं' : 'Does not apply') },
    );
  }
  return (
    <Card>
      <CardHeader title={hi ? 'हाँ कहने से पहले मुख्य बातें' : 'Key facts before you agree'} icon="info"
        subtitle={hi ? 'ग्राहक सूचना पत्र। पूरी शर्तें पॉलिसी की शर्तों में हैं।' : 'The customer information sheet. The full terms are in the policy wording.'} />
      <CardBody className="pg-stack">
        <KeyValue columns={2} items={items} />
        {v.facts?.notCovered.length ? (
          <div className="pg-stack pg-stack--tight">
            <span className="pg-small pg-muted">{hi ? 'क्या कवर नहीं है (मुख्य बातें)' : 'What is not covered (main points)'}</span>
            <ul className="pl-list pl-list--cols">{v.facts.notCovered.slice(0, 8).map((n) => <li key={n.en}>{t(n, hi)}</li>)}</ul>
          </div>
        ) : null}
        <p className="pg-small pg-muted">{hi ? 'क्लेम या शिकायत के लिए इसी ऐप में "क्लेम" और "शिकायतें" देखें।' : 'For a claim or a complaint, use Claims and Complaints in this app.'}</p>
      </CardBody>
    </Card>
  );
}

function Answers({ v, locale }: { v: ProposalView; locale: Locale }) {
  const hi = locale === 'hi';
  const d = v.declarations!;
  const yn = (a: string) => (a === 'yes' ? (hi ? 'हाँ' : 'Yes') : (hi ? 'नहीं' : 'No'));
  const items = d.line === 'health'
    ? HEALTH_QUESTIONS.map((x) => ({ label: t(x.text, hi), value: yn(d.health[x.key]) }))
    : MOTOR_QUESTIONS.map((x) => ({ label: t(x.text, hi), value: yn(d.motor[x.key]) }));
  return (
    <Card tone="muted">
      <CardHeader title={hi ? 'आपके जवाब' : 'Your answers'} icon="check-circle" level={3}
        subtitle={v.declaredAt ? (hi ? `${formatDateTime(v.declaredAt, locale)} को दिए` : `Given on ${formatDateTime(v.declaredAt, locale)}`) : undefined} />
      <CardBody className="pg-stack">
        <KeyValue dense items={items} />
        {d.line === 'health' && d.health.memberConditions.length ? (
          <ul className="pl-list">
            {d.health.memberConditions.map((c) => <li key={`${c.member}-${c.text}`}><strong>{v.members[c.member]?.name ?? ''}</strong>: {c.text}</li>)}
          </ul>
        ) : null}
      </CardBody>
    </Card>
  );
}

function Summary({ v, locale }: { v: ProposalView; locale: Locale }) {
  const hi = locale === 'hi';
  return (
    <Card>
      <CardHeader title={v.line === 'health' ? (hi ? 'कौन कवर होगा' : 'Who is covered') : (hi ? 'आपकी कार' : 'Your car')} icon={v.line === 'health' ? 'users' : 'car'} level={3} />
      <CardBody className="pg-stack">
        {v.line === 'health' ? (
          <ul className="pg-list pg-list--divided" role="list">
            {v.members.map((m) => (
              <li key={m.index} className="pg-stack pg-stack--tight">
                <strong>{m.name}</strong>
                <span className="pg-small pg-muted">{relationText(m.relation, hi)} · {hi ? `${m.age} साल` : `Age ${m.age}`}</span>
              </li>
            ))}
          </ul>
        ) : v.vehicle ? (
          <KeyValue dense items={[
            { label: hi ? 'पंजीकरण नंबर' : 'Registration number', value: <span className="pg-num">{v.vehicle.regNo}</span> },
            { label: hi ? 'मेक और मॉडल' : 'Make and model', value: `${v.vehicle.make} ${v.vehicle.model}` },
            { label: hi ? 'निर्माण वर्ष' : 'Year made', value: String(v.vehicle.manufactureYear) },
            { label: hi ? 'इंजन' : 'Engine', value: `${v.vehicle.cc} cc` },
            ...(v.vehicle.financier ? [{ label: hi ? 'लोन' : 'Loan from', value: v.vehicle.financier }] : []),
          ]} />
        ) : null}
        {v.nominee ? (
          <p className="pg-small">{hi ? 'नामित व्यक्ति: ' : 'Nominee: '}<strong>{v.nominee.name}</strong> ({relationText(v.nominee.relation, hi)})</p>
        ) : null}
        {v.options.addOns.length ? (
          <p className="pg-small">{hi ? 'ऐड-ऑन: ' : 'Add-ons: '}{v.options.addOns.map((c) => v.addOnMenu.find((a) => a.code === c)?.label ?? v.facts?.addOns.find((a) => a.code === c)?.label).filter(Boolean).map((l) => t(l!, hi)).join(', ')}</p>
        ) : null}
      </CardBody>
    </Card>
  );
}
