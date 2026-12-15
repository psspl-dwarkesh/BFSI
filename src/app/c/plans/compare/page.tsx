// The plans we sell, side by side, health and motor. Plan terms come from the plan catalogue (live configuration),
// cover terms from the product rules, and prices from the pricing rules for a stated example. The customer's own
// plan is marked.
import type { ReactNode } from 'react';
import { getLocale } from '@/i18n';
import type { Locale } from '@/i18n/shared';
import { read } from '@/server/command';
import { formatINR } from '@/server/core/money';
import type { HealthFacts, MotorFacts } from '@/server/domain/sales/compare';
import type { Bilingual } from '@/server/engines/types';
import { requirePortal } from '@/server/portal';
import { planComparison, type ComparisonColumn } from '@/server/read/plans';
import { Amount, Badge, ButtonLink, Card, CardBody, CardHeader, PageHeader, TableScroll } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';
import { monthsText } from '../_components/Benefits';
import { t } from '../copy';
import '../plans.css';

export const generateMetadata = () => localTitle('Compare plans', 'प्लान की तुलना');
export const dynamic = 'force-dynamic';

type Row = { label: string; cell: (c: ComparisonColumn) => ReactNode };

function CompareTable({ id, caption, columns, rows, locale }: { id: string; caption: string; columns: ComparisonColumn[]; rows: Row[]; locale: Locale }) {
  const hi = locale === 'hi';
  const own = (c: ComparisonColumn) => (c.own ? 'pl-own' : undefined);
  return (
    <TableScroll labelledBy={`${id}-caption`}>
      <table className="ui-table pl-compare">
        <caption id={`${id}-caption`} className="visually-hidden">{caption}</caption>
        <thead>
          <tr>
            <td />
            {columns.map((c) => (
              <th key={c.code} scope="col" className={own(c)}>
                <span className="pl-compare__plan">
                  <span className="pl-compare__name">{t(c.name, hi)}</span>
                  {c.own ? <Badge tone="accent" icon="check-circle">{hi ? 'आपका प्लान' : 'Your plan'}</Badge> : null}
                  <span className="pg-small pg-muted">{t(c.summary, hi)}</span>
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              {columns.map((c) => <td key={c.code} className={own(c)}>{r.cell(c)}</td>)}
            </tr>
          ))}
          <tr>
            <th scope="row">{hi ? 'सालाना कीमत, शुरुआत' : 'Yearly price from'}</th>
            {columns.map((c) => (
              <td key={c.code} className={own(c)}>
                <span className="pg-stack pg-stack--tight">
                  <Amount paise={c.fromPaise} locale={locale} strong />
                  <span className="pg-small pg-muted">{t(c.assumption, hi)}</span>
                </span>
              </td>
            ))}
          </tr>
          <tr>
            <td />
            {columns.map((c) => (
              <td key={c.code} className={own(c)}>
                <ButtonLink href={`/c/plans/buy/${c.code}`} size="sm" variant={c.own ? 'secondary' : 'primary'} iconEnd="arrow-right">
                  {hi ? 'अपनी कीमत देखें' : 'Get your price'}<span className="visually-hidden">: {t(c.name, hi)}</span>
                </ButtonLink>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </TableScroll>
  );
}

function healthRows(locale: Locale): Row[] {
  const hi = locale === 'hi';
  const inr = (p: number) => formatINR(p, { locale });
  const f = (c: ComparisonColumn) => c.facts as HealthFacts;
  const list = (items: string[]) => <ul>{items.map((i) => <li key={i}>{i}</li>)}</ul>;
  return [
    { label: hi ? 'किसे कवर करता है' : 'Who it covers', cell: (c) => f(c).cover === 'individual'
      ? (hi ? 'एक व्यक्ति' : 'One person')
      : f(c).maxChildren > 0
        ? (hi ? `${f(c).maxAdults} वयस्क और ${f(c).maxChildren} बच्चे तक, एक साझा राशि` : `Up to ${f(c).maxAdults} adults and ${f(c).maxChildren} children, one shared amount`)
        : (hi ? `${f(c).maxAdults} वयस्क तक, एक साझा राशि` : `Up to ${f(c).maxAdults} adults, one shared amount`) },
    { label: hi ? 'जुड़ने की उम्र' : 'Joining age', cell: (c) => hi ? `${f(c).entryAge.adultMin} से ${f(c).entryAge.adultMax} साल` : `${f(c).entryAge.adultMin} to ${f(c).entryAge.adultMax} years` },
    { label: hi ? 'बीमा राशि' : 'Sum insured', cell: (c) => `${inr(f(c).sumInsuredMinPaise)} ${hi ? 'से' : 'to'} ${inr(f(c).sumInsuredMaxPaise)}` },
    { label: hi ? 'कमरे का किराया' : 'Room rent', cell: (c) => <>
      {hi ? `बीमा राशि का ${f(c).roomRentPercentPerDay}% प्रति दिन` : `${f(c).roomRentPercentPerDay}% of sum insured a day`}
      {c.addOns.some((a) => a.code === 'room_rent_waiver') ? <span className="pl-why">{hi ? 'ऐड-ऑन से कोई सीमा नहीं' : 'No limit with the add-on'}</span> : null}
    </> },
    { label: hi ? 'ICU' : 'ICU', cell: (c) => hi ? `बीमा राशि का ${f(c).icuPercentPerDay}% प्रति दिन` : `${f(c).icuPercentPerDay}% of sum insured a day` },
    { label: hi ? 'सह-भुगतान' : 'Co-pay', cell: (c) => f(c).copayPercent > 0
      ? (hi ? `हर क्लेम का ${f(c).copayPercent}%` : `${f(c).copayPercent}% of each claim`)
      : (hi ? `कोई नहीं (${f(c).seniorCopay.fromAge} साल से ${f(c).seniorCopay.percent}%)` : `None (${f(c).seniorCopay.percent}% from age ${f(c).seniorCopay.fromAge})`) },
    { label: hi ? 'कटौती योग्य राशि (वैकल्पिक)' : 'Deductible (optional)', cell: (c) => {
      const opts = f(c).deductibleOptionsPaise.filter((d) => d > 0);
      return opts.length ? opts.map(inr).join(', ') : (hi ? 'उपलब्ध नहीं' : 'Not offered');
    } },
    { label: hi ? 'प्रतीक्षा अवधि' : 'Waiting periods', cell: (c) => list([
      hi ? `बीमारी: ${f(c).waiting.initialDays} दिन` : `Illness: ${f(c).waiting.initialDays} days`,
      hi ? `कुछ बीमारियाँ: ${monthsText(f(c).waiting.specificMonths, hi)}` : `Some illnesses: ${monthsText(f(c).waiting.specificMonths, hi)}`,
      hi ? `पहले से मौजूद बीमारी: ${monthsText(f(c).waiting.pedMonths, hi)}` : `Earlier conditions: ${monthsText(f(c).waiting.pedMonths, hi)}`,
    ]) },
    { label: hi ? 'भर्ती से पहले और बाद' : 'Before and after a stay', cell: (c) => hi ? `${f(c).preHospitalisationDays} दिन पहले, ${f(c).postHospitalisationDays} दिन बाद` : `${f(c).preHospitalisationDays} days before, ${f(c).postHospitalisationDays} days after` },
    { label: hi ? 'नो-क्लेम बोनस' : 'No-claim bonus', cell: (c) => hi ? `हर साल +${f(c).bonus.stepPercent}%, अधिकतम ${f(c).bonus.capPercent}%` : `+${f(c).bonus.stepPercent}% a year, up to ${f(c).bonus.capPercent}%` },
    { label: hi ? 'ऐड-ऑन' : 'Add-ons', cell: (c) => c.addOns.length ? list(c.addOns.map((a) => t(a.label, hi))) : (hi ? 'कोई नहीं' : 'None') },
  ];
}

/**
 * The first four perils as one phrase: "Accident, collision, fire, explosion and more". The names are written to
 * stand alone in lists, so after the first one English drops the capital.
 */
function perilSentence(perils: Bilingual[], hi: boolean): string {
  const names = perils.slice(0, 4).map((p, i) => {
    const name = t(p, hi);
    return hi || i === 0 ? name : name.charAt(0).toLowerCase() + name.slice(1);
  });
  return names.join(', ') + (perils.length > 4 ? (hi ? ' और अधिक' : ' and more') : '');
}

function motorRows(locale: Locale): Row[] {
  const hi = locale === 'hi';
  const inr = (p: number) => formatINR(p, { locale });
  const f = (c: ComparisonColumn) => c.facts as MotorFacts;
  return [
    { label: hi ? 'कवर' : 'Cover', cell: (c) => f(c).ownDamage ? (hi ? 'आपकी कार और दूसरे लोग' : 'Your car and other people') : (hi ? 'केवल दूसरे लोग (कानूनी न्यूनतम)' : 'Other people only (the legal minimum)') },
    { label: hi ? 'आपकी कार का नुकसान' : 'Damage to your car', cell: (c) => f(c).ownDamage
      ? <>{hi ? 'कवर' : 'Covered'}<span className="pl-why">{perilSentence(f(c).perils, hi)}</span></>
      : (hi ? 'कवर नहीं' : 'Not covered') },
    { label: hi ? 'दूसरों की संपत्ति का नुकसान' : 'Damage to others\' property', cell: (c) => hi ? `${inr(f(c).thirdPartyPropertyLimitPaise)} तक` : `Up to ${inr(f(c).thirdPartyPropertyLimitPaise)}` },
    { label: hi ? 'दूसरों को चोट' : 'Injury to others', cell: () => hi ? 'बिना सीमा, कानून के अनुसार' : 'No limit, as the law sets' },
    { label: hi ? 'नो-क्लेम बोनस' : 'No-claim bonus', cell: (c) => f(c).ncbApplies ? (hi ? 'खुद के नुकसान के प्रीमियम पर 50% तक छूट' : 'Up to 50% off the own-damage premium') : (hi ? 'लागू नहीं' : 'Does not apply') },
    { label: hi ? 'अनिवार्य कटौती' : 'Compulsory deductible', cell: (c) => f(c).ownDamage
      ? (hi ? `1,500 cc तक ${inr(f(c).compulsoryDeductible.upTo1500ccPaise)}, उससे ऊपर ${inr(f(c).compulsoryDeductible.above1500ccPaise)}` : `${inr(f(c).compulsoryDeductible.upTo1500ccPaise)} up to 1,500 cc, ${inr(f(c).compulsoryDeductible.above1500ccPaise)} above`)
      : (hi ? 'लागू नहीं' : 'Does not apply') },
    { label: hi ? 'आपकी चुनी कटौती (वैकल्पिक)' : 'Voluntary deductible (optional)', cell: (c) => {
      const opts = f(c).voluntaryDeductibleOptionsPaise.filter((d) => d > 0);
      return opts.length ? opts.map(inr).join(', ') : (hi ? 'उपलब्ध नहीं' : 'Not offered');
    } },
    { label: hi ? 'ऐड-ऑन' : 'Add-ons', cell: (c) => c.addOns.length ? <ul>{c.addOns.map((a) => <li key={a.code}>{t(a.label, hi)}</li>)}</ul> : (hi ? 'कोई नहीं' : 'None') },
  ];
}

export default async function ComparePage() {
  const [actor, locale] = await Promise.all([requirePortal('customer'), getLocale()]);
  const v = await read((db, at) => planComparison(db, actor, at));
  const hi = locale === 'hi';

  return (
    <div className="pg">
      <PageHeader
        title={hi ? 'प्लान की तुलना करें' : 'Compare plans'}
        subtitle={hi ? 'हमारे प्लान साथ-साथ। आपका मौजूदा प्लान चिह्नित है।' : 'Our plans side by side. Your current plan is marked.'}
        breadcrumbs={[{ label: hi ? 'प्लान' : 'Plans', href: '/c/plans' }, { label: hi ? 'तुलना' : 'Compare' }]}
      />

      {v.ownPlans.length ? (
        <p className="pg-small">
          {hi ? 'आपके पास अभी: ' : 'You hold: '}
          {v.ownPlans.map((o, i) => (
            <span key={o.policyNo}>{i ? ', ' : ''}{o.planName} (<span className="pg-num">{o.policyNo}</span>)</span>
          ))}
        </p>
      ) : null}

      <Card>
        <CardHeader title={hi ? 'स्वास्थ्य बीमा' : 'Health insurance'} icon="heart-pulse"
          subtitle={hi ? 'छोटी स्क्रीन पर तालिका को बगल में स्क्रॉल करें।' : 'On a small screen, scroll the table sideways.'} />
        <CardBody>
          <CompareTable id="pl-health" caption={hi ? 'स्वास्थ्य प्लान की तुलना' : 'Health plans compared'} columns={v.health} rows={healthRows(locale)} locale={locale} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={hi ? 'मोटर बीमा' : 'Motor insurance'} icon="car" />
        <CardBody>
          <CompareTable id="pl-motor" caption={hi ? 'मोटर प्लान की तुलना' : 'Motor plans compared'} columns={v.motor} rows={motorRows(locale)} locale={locale} />
        </CardBody>
      </Card>

      <p className="pg-small pg-muted">
        {hi
          ? 'कीमतें उदाहरण के लिए हैं, जैसा हर कीमत के नीचे लिखा है। आपकी कीमत आपकी उम्र, वाहन और चुने विकल्पों पर निर्भर करती है। 18% GST मोटर बीमा पर लागू है; व्यक्तिगत स्वास्थ्य बीमा पर GST नहीं है।'
          : 'Prices are for the example written under each one. Your price depends on your age, vehicle and the options you choose. Motor prices include 18% GST; individual health insurance has no GST.'}
      </p>
    </div>
  );
}
