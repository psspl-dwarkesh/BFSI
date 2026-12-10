// Policy benefits in plain words, from the policy and its product rules (src/server/domain/sales/benefits.ts).
// Server components: the overview shows the short summary, the benefits page the full view.
import type { ReactNode } from 'react';
import { formatDate } from '@/i18n';
import type { Locale } from '@/i18n/shared';
import { formatINR } from '@/server/core/money';
import type { PolicyBenefits, WaitingPeriod } from '@/server/domain/sales/benefits';
import { Amount, Card, CardBody, CardHeader, StatusChip } from '@/ui';
import { relationText, t } from '../copy';

type Health = NonNullable<PolicyBenefits['health']>;
type Motor = NonNullable<PolicyBenefits['motor']>;

const inr = (paise: number, locale: Locale) => formatINR(paise, { locale });

/** "3 years" or "18 months". */
export function monthsText(months: number, hi: boolean): string {
  if (months % 12 === 0) {
    const y = months / 12;
    return hi ? `${y} साल` : `${y} ${y === 1 ? 'year' : 'years'}`;
  }
  return hi ? `${months} महीने` : `${months} months`;
}

export function roomRentText(h: Health, locale: Locale): string {
  const hi = locale === 'hi';
  if (h.roomRent.waived) return hi ? 'कोई सीमा नहीं (रूम रेंट ऐड-ऑन)' : 'No limit (room rent add-on)';
  return hi
    ? `बीमा राशि का ${h.roomRent.percentPerDay}% प्रति दिन तक (${inr(h.roomRent.paisePerDay, locale)})`
    : `Up to ${h.roomRent.percentPerDay}% of sum insured a day (${inr(h.roomRent.paisePerDay, locale)})`;
}

export function copayText(h: Health, locale: Locale): string {
  const hi = locale === 'hi';
  const paying = h.copay.members.filter((m) => m.percent > 0);
  if (h.copay.policyPercent > 0) return hi ? `हर क्लेम का ${h.copay.policyPercent}% आप देते हैं` : `You pay ${h.copay.policyPercent}% of each claim`;
  if (paying.length) {
    return hi
      ? `${paying.map((m) => m.name).join(', ')}: हर क्लेम का ${paying[0].percent}% (${h.copay.seniorAge} साल की उम्र से)`
      : `${paying.map((m) => m.name).join(', ')}: ${paying[0].percent}% of each claim (from age ${h.copay.seniorAge})`;
  }
  return hi ? `कोई नहीं। ${h.copay.seniorAge} साल की उम्र से ${h.copay.seniorPercent}% लागू होता है।` : `None. ${h.copay.seniorPercent}% applies from age ${h.copay.seniorAge}.`;
}

export function deductibleText(paise: number, locale: Locale, line: 'health' | 'motor'): string {
  const hi = locale === 'hi';
  if (!paise) return hi ? 'कोई नहीं' : 'None';
  return line === 'health'
    ? (hi ? `हर पॉलिसी साल में क्लेम के पहले ${inr(paise, locale)} आप देते हैं` : `You pay the first ${inr(paise, locale)} of claims each policy year`)
    : (hi ? `हर क्लेम पर ${inr(paise, locale)}, अनिवार्य कटौती के अलावा` : `${inr(paise, locale)} on each claim, on top of the compulsory amount`);
}

export function waitingText(w: WaitingPeriod, locale: Locale): { title: string; body: string } {
  const hi = locale === 'hi';
  switch (w.code) {
    case 'initial':
      return {
        title: hi ? `पहले ${w.days} दिन` : `First ${w.days} days`,
        body: hi ? 'शुरू के इन दिनों में बीमारी का इलाज कवर नहीं होता। दुर्घटना पहले दिन से कवर है।' : 'Illness is not covered in these first days. Accidents are covered from day one.',
      };
    case 'specific':
      return {
        title: hi ? `कुछ बीमारियाँ: ${monthsText(w.months ?? 0, hi)}` : `Some illnesses: ${monthsText(w.months ?? 0, hi)}`,
        body: hi ? 'नीचे दी गई बीमारियों का इलाज इस अवधि के बाद कवर होता है।' : 'Treatment for the illnesses listed below is covered after this time.',
      };
    case 'ped':
      return {
        title: hi ? `पहले से मौजूद बीमारियाँ: ${monthsText(w.months ?? 0, hi)}` : `Conditions you had before joining: ${monthsText(w.months ?? 0, hi)}`,
        body: hi ? 'जुड़ने से पहले की बीमारियाँ इस अवधि के बाद कवर होती हैं।' : 'Conditions you had before you joined are covered after this time.',
      };
    default:
      return {
        title: hi ? `${monthsText(w.months ?? 0, hi)} के बाद पक्की सुरक्षा` : `Settled after ${monthsText(w.months ?? 0, hi)}`,
        body: hi ? 'इतने समय लगातार कवर के बाद, धोखाधड़ी को छोड़कर, हम आपकी दी गई जानकारी पर सवाल नहीं उठा सकते।' : 'After this much continuous cover, we cannot question what you told us, except for fraud.',
      };
  }
}

function Facts({ items }: { items: Array<{ label: string; value: ReactNode; note?: string | null }> }) {
  return (
    <dl className="pl-facts">
      {items.map((i) => (
        <div key={i.label}>
          <dt>{i.label}</dt>
          <dd>{i.value}{i.note ? <span className="pl-facts__note">{i.note}</span> : null}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The few facts that matter most, for the plans overview. */
export function BenefitSummary({ b, locale }: { b: PolicyBenefits; locale: Locale }) {
  const hi = locale === 'hi';
  const dates = { label: hi ? 'कवर' : 'Cover dates', value: `${formatDate(b.period.start, locale)} ${hi ? 'से' : 'to'} ${formatDate(b.period.end, locale)}` };
  const renewal = { label: hi ? 'रिन्यूअल की तारीख' : 'Renewal date', value: formatDate(b.period.renewalDue, locale) };
  if (b.health) {
    const h = b.health;
    return (
      <Facts items={[
        { label: hi ? 'बीमा राशि' : 'Sum insured', value: <Amount paise={b.cover.sumInsuredPaise} locale={locale} />, note: b.cover.bonusPaise ? (hi ? `बोनस सहित ${inr(b.cover.totalPaise, locale)}` : `${inr(b.cover.totalPaise, locale)} with bonus`) : null },
        { label: hi ? 'कौन कवर है' : 'Who is covered', value: h.members.map((m) => `${m.name} (${relationText(m.relation, hi)})`).join(', ') || (hi ? 'कोई सदस्य दर्ज नहीं' : 'No members recorded') },
        { label: hi ? 'कमरे का किराया' : 'Room rent', value: roomRentText(h, locale) },
        { label: hi ? 'सह-भुगतान' : 'Co-pay', value: copayText(h, locale) },
        { label: hi ? 'कटौती योग्य राशि' : 'Deductible', value: deductibleText(h.deductiblePaise, locale, 'health') },
        dates,
        renewal,
      ]} />
    );
  }
  const m = b.motor as Motor;
  return (
    <Facts items={[
      m.thirdPartyOnly
        ? { label: hi ? 'कवर' : 'Cover', value: hi ? 'केवल थर्ड-पार्टी' : 'Third party only' }
        : { label: hi ? 'बीमित मूल्य (IDV)' : 'Insured value (IDV)', value: <Amount paise={m.idvPaise} locale={locale} /> },
      { label: hi ? 'वाहन' : 'Vehicle', value: [m.vehicle.regNo, m.vehicle.makeModel].filter(Boolean).join(' · ') || (hi ? 'विवरण पॉलिसी शेड्यूल में' : 'Details on your policy schedule') },
      ...(m.thirdPartyOnly ? [] : [{ label: hi ? 'नो-क्लेम बोनस' : 'No-claim bonus', value: `${m.ncbPercent}%` }]),
      { label: hi ? 'कटौती योग्य राशि' : 'Deductible', value: deductibleText(m.voluntaryDeductiblePaise, locale, 'motor') },
      dates,
      renewal,
    ]} />
  );
}

function List({ items, cols }: { items: string[]; cols?: boolean }) {
  return <ul className={cols ? 'pl-list pl-list--cols' : 'pl-list'}>{items.map((i) => <li key={i}>{i}</li>)}</ul>;
}

/** Everything for one policy: what is covered, who, waiting periods, limits, add-ons and what is not covered. */
export function BenefitDetail({ b, locale }: { b: PolicyBenefits; locale: Locale }) {
  const hi = locale === 'hi';
  return (
    <div className="pg-stack pg-stack--loose">
      {b.health ? <HealthDetail b={b} h={b.health} locale={locale} /> : null}
      {b.motor ? <MotorDetail b={b} m={b.motor} locale={locale} /> : null}
      <Card>
        <CardHeader title={hi ? 'ऐड-ऑन' : 'Add-ons'} icon="layers" />
        <CardBody>
          {b.addOns.length ? (
            <ul className="cp-points">
              {b.addOns.map((a) => (
                <li key={a.code}>
                  <span className="cp-points__body">
                    <span className="cp-points__title">{t(a.label, hi)}</span>
                    {a.effect ? <span className="pg-small pg-muted">{t(a.effect, hi)}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : <p className="pg-muted">{hi ? 'इस पॉलिसी पर कोई ऐड-ऑन नहीं है।' : 'This policy has no add-ons.'}</p>}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title={hi ? 'क्या कवर नहीं है' : 'What is not covered'} icon="x-circle"
          subtitle={hi ? 'मुख्य बातें। पूरी सूची पॉलिसी की शर्तों में है।' : 'The main points. The full list is in your policy wording.'} />
        <CardBody><List items={b.notCovered.map((n) => t(n, hi))} cols /></CardBody>
      </Card>
    </div>
  );
}

function HealthDetail({ b, h, locale }: { b: PolicyBenefits; h: Health; locale: Locale }) {
  const hi = locale === 'hi';
  return (
    <>
      <Card>
        <CardHeader title={hi ? 'आपको क्या मिलता है' : 'What you are covered for'} icon="shield-check" />
        <CardBody>
          <Facts items={[
            { label: hi ? 'बीमा राशि' : 'Sum insured', value: <Amount paise={b.cover.sumInsuredPaise} locale={locale} />, note: hi ? 'हर पॉलिसी साल में अस्पताल के बिलों के लिए' : 'For hospital bills in each policy year' },
            { label: hi ? 'संचित बोनस' : 'Bonus earned', value: <Amount paise={h.bonus.paise} locale={locale} />,
              note: hi ? `हर बिना-क्लेम साल पर बीमा राशि का ${h.bonus.stepPercent}%, अधिकतम ${h.bonus.capPercent}%` : `${h.bonus.stepPercent}% of sum insured for each claim-free year, up to ${h.bonus.capPercent}%` },
            { label: hi ? 'कुल कवर' : 'Total cover', value: <Amount paise={b.cover.totalPaise} locale={locale} strong /> },
            { label: hi ? 'कमरे का किराया' : 'Room rent', value: roomRentText(h, locale) },
            { label: hi ? 'ICU' : 'ICU', value: hi ? `बीमा राशि का ${h.icu.percentPerDay}% प्रति दिन तक (${inr(h.icu.paisePerDay, locale)})` : `Up to ${h.icu.percentPerDay}% of sum insured a day (${inr(h.icu.paisePerDay, locale)})` },
            { label: hi ? 'सह-भुगतान' : 'Co-pay', value: copayText(h, locale) },
            { label: hi ? 'कटौती योग्य राशि' : 'Deductible', value: deductibleText(h.deductiblePaise, locale, 'health') },
            { label: hi ? 'भर्ती से पहले और बाद' : 'Before and after a stay', value: hi ? `भर्ती से ${h.preHospitalisationDays} दिन पहले और ${h.postHospitalisationDays} दिन बाद के खर्च` : `Costs ${h.preHospitalisationDays} days before and ${h.postHospitalisationDays} days after a hospital stay` },
            { label: hi ? 'ग्रेस अवधि' : 'Grace period', value: hi ? `समाप्ति के बाद रिन्यू करने के लिए ${h.grace.days} दिन` : `${h.grace.days} days to renew after the end date`,
              note: h.grace.coverInGrace ? (hi ? 'इस दौरान कवर जारी रहता है।' : 'Cover continues in this time.') : (hi ? 'इस दौरान शुरू हुआ इलाज कवर नहीं होता।' : 'Treatment that starts in this time is not covered.') },
          ]} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={hi ? 'कौन कवर है' : 'Who is covered'} icon="users" />
        <CardBody>
          {h.members.length ? (
            <ul className="cp-grid cp-grid--sm" role="list">
              {h.members.map((m) => {
                const copay = h.copay.members.find((c) => c.name === m.name)?.percent ?? 0;
                return (
                  <li key={`${m.name}-${m.coveredSince}`} className="pg-linkcard">
                    <span className="pg-linkcard__title">{m.name}</span>
                    <span className="pg-small pg-muted">{relationText(m.relation, hi)} · {hi ? `${m.age} साल` : `Age ${m.age}`}</span>
                    <span className="pg-small">{hi ? 'कवर शुरू' : 'Covered since'} {formatDate(m.coveredSince, locale)}</span>
                    {copay ? <span className="pg-small">{hi ? `सह-भुगतान ${copay}%` : `Co-pay ${copay}%`}</span> : null}
                    {m.preExisting.length ? <span className="pg-small">{hi ? 'बताई गई बीमारी: ' : 'Declared: '}{m.preExisting.join(', ')}</span> : null}
                  </li>
                );
              })}
            </ul>
          ) : <p className="pg-muted">{hi ? 'इस पॉलिसी पर कोई सदस्य दर्ज नहीं है।' : 'No members are recorded on this policy.'}</p>}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={hi ? 'प्रतीक्षा अवधि' : 'Waiting periods'} icon="clock"
          subtitle={hi ? 'हर व्यक्ति के लिए, उसके कवर शुरू होने की तारीख से।' : 'For each person, from the date their cover started.'} />
        <CardBody>
          <ul className="pl-waits">
            {h.waiting.map((w) => {
              const text = waitingText(w, locale);
              return (
                <li key={w.code}>
                  <span className="pl-waits__title">{text.title}</span>
                  <span className="pg-small pg-muted">{text.body}</span>
                  {w.code === 'specific' && h.specificDiseases.length ? <span className="pg-small">{h.specificDiseases.map((d) => t(d, hi)).join(', ')}</span> : null}
                  {w.members.length ? (
                    <ul className="pl-waits__people">
                      {w.members.map((m) => (
                        <li key={m.name}>
                          <span>{m.name}</span>
                          {m.served
                            ? <StatusChip tone="good" size="sm">{hi ? 'पूरी हुई' : 'Served'}</StatusChip>
                            : <StatusChip tone="neutral" size="sm" icon="clock">{hi ? `${formatDate(m.endsOn, locale)} तक` : `Until ${formatDate(m.endsOn, locale)}`}</StatusChip>}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </CardBody>
      </Card>

      {h.subLimits.length ? (
        <Card>
          <CardHeader title={hi ? 'कुछ इलाजों पर सीमा' : 'Limits on some treatments'} icon="list" />
          <CardBody>
            <Facts items={h.subLimits.map((s) => ({
              label: t(s.label, hi),
              value: <Amount paise={s.capPaise} locale={locale} />,
              note: s.per ? t(s.per, hi) : null,
            }))} />
          </CardBody>
        </Card>
      ) : null}
    </>
  );
}

function MotorDetail({ b, m, locale }: { b: PolicyBenefits; m: Motor; locale: Locale }) {
  const hi = locale === 'hi';
  const cd = m.compulsoryDeductible;
  return (
    <>
      {m.vehicle.regNo || m.vehicle.makeModel ? (
        <Card>
          <CardHeader title={hi ? 'आपका वाहन' : 'Your vehicle'} icon="car" />
          <CardBody>
            <Facts items={[
              ...(m.vehicle.regNo ? [{ label: hi ? 'पंजीकरण नंबर' : 'Registration number', value: <span className="pg-num">{m.vehicle.regNo}</span> }] : []),
              ...(m.vehicle.makeModel ? [{ label: hi ? 'मेक और मॉडल' : 'Make and model', value: m.vehicle.makeModel }] : []),
              ...(m.vehicle.year ? [{ label: hi ? 'निर्माण वर्ष' : 'Year made', value: String(m.vehicle.year) }] : []),
              ...(m.vehicle.cc ? [{ label: hi ? 'इंजन' : 'Engine', value: `${m.vehicle.cc} cc` }] : []),
            ]} />
          </CardBody>
        </Card>
      ) : null}
      <Card>
        <CardHeader title={hi ? 'आपको क्या मिलता है' : 'What you are covered for'} icon="shield-check" />
        <CardBody className="pg-stack">
          {m.thirdPartyOnly ? (
            <Facts items={[
              { label: hi ? 'कवर' : 'Cover', value: hi ? 'केवल थर्ड-पार्टी' : 'Third party only', note: hi ? 'दूसरों को चोट और उनकी संपत्ति का नुकसान। आपकी अपनी कार नहीं।' : 'Injury to others and damage to their property. Not your own car.' },
              { label: hi ? 'दूसरों की संपत्ति का नुकसान' : 'Damage to other people\'s property', value: <Amount paise={m.thirdPartyPropertyLimitPaise} locale={locale} />, note: hi ? 'अधिकतम राशि' : 'Up to this amount' },
              { label: hi ? 'दूसरों को चोट या मृत्यु' : 'Injury or death of others', value: hi ? 'बिना सीमा, कानून के अनुसार' : 'No limit, as the law sets' },
            ]} />
          ) : (
            <Facts items={[
              { label: hi ? 'बीमित मूल्य (IDV)' : 'Insured value (IDV)', value: <Amount paise={m.idvPaise} locale={locale} strong />, note: hi ? 'कार चोरी होने या पूरी तरह खराब होने पर हम यह राशि देते हैं' : 'What we pay if the car is stolen or written off' },
              { label: hi ? 'नो-क्लेम बोनस' : 'No-claim bonus', value: `${m.ncbPercent}%`, note: hi ? `खुद के नुकसान के प्रीमियम पर छूट। समाप्ति के ${m.ncbRetentionDays} दिन के भीतर रिन्यू करने पर बनी रहती है।` : `Off the own-damage premium. You keep it if you renew within ${m.ncbRetentionDays} days of the end date.` },
              { label: hi ? 'अनिवार्य कटौती' : 'Compulsory deductible',
                value: cd.paise !== null ? <Amount paise={cd.paise} locale={locale} /> : (hi ? `1,500 cc तक ${inr(cd.upTo1500ccPaise, locale)}, उससे ऊपर ${inr(cd.above1500ccPaise, locale)}` : `${inr(cd.upTo1500ccPaise, locale)} up to 1,500 cc, ${inr(cd.above1500ccPaise, locale)} above`),
                note: hi ? 'हर क्लेम पर आप देते हैं' : 'You pay this on each claim' },
              { label: hi ? 'आपकी चुनी कटौती' : 'Your chosen deductible', value: deductibleText(m.voluntaryDeductiblePaise, locale, 'motor') },
              { label: hi ? 'पूरी तरह खराब (टोटल लॉस)' : 'Written off', value: hi ? `मरम्मत का खर्च IDV के ${m.totalLossPercent}% से ज़्यादा हो` : `When repairs cost more than ${m.totalLossPercent}% of the IDV` },
            ]} />
          )}
          {m.perils.length ? (
            <div className="pg-stack pg-stack--tight">
              <span className="pg-small pg-muted">{hi ? 'आपकी कार को इनसे हुआ नुकसान कवर है' : 'Damage to your car from these is covered'}</span>
              <List items={m.perils.map((p) => t(p, hi))} cols />
            </div>
          ) : null}
        </CardBody>
      </Card>
      <p className="pg-small pg-muted">{hi ? `कवर ${formatDate(b.period.start, locale)} से ${formatDate(b.period.end, locale)} तक।` : `Cover from ${formatDate(b.period.start, locale)} to ${formatDate(b.period.end, locale)}.`}</p>
    </>
  );
}
