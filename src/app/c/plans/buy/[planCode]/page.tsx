// Buy a plan, step 1: choose the options and who or what to cover, then see the price.
import { randomUUID } from 'node:crypto';
import { notFound } from 'next/navigation';
import { getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { buyPlanView } from '@/server/read/plans';
import { Amount, ButtonLink, Card, CardBody, CardHeader, PageHeader, ProgressSteps } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';
import { monthsText } from '../../_components/Benefits';
import { buySteps, t } from '../../copy';
import { BuyForm } from './BuyForm';
import '../../plans.css';

export const generateMetadata = async ({ params }: { params: Promise<{ planCode: string }> }) =>
  localTitle('Get your price', 'अपनी कीमत देखें', (await params).planCode);
export const dynamic = 'force-dynamic';

export default async function BuyPage({ params }: { params: Promise<{ planCode: string }> }) {
  const [{ planCode }, actor, locale] = await Promise.all([params, requirePortal('customer'), getLocale()]);
  const v = await read((db, at) => buyPlanView(db, actor, decodeURIComponent(planCode), at));
  if (!v) notFound();
  const hi = locale === 'hi';
  const f = v.facts.facts;

  return (
    <div className="pg">
      <PageHeader
        title={t(v.plan.name, hi)}
        subtitle={t(v.plan.summary, hi)}
        breadcrumbs={[{ label: hi ? 'प्लान' : 'Plans', href: '/c/plans' }, { label: t(v.plan.name, hi) }]}
      />
      <ProgressSteps steps={buySteps(hi)} current={0} locale={locale} label={hi ? 'प्लान खरीदने के चरण' : 'Steps to buy a plan'} />

      <div className="cp-cols">
        <div className="pg-stack pg-stack--loose">
          <Card>
            <CardHeader title={hi ? 'अपने विकल्प चुनें' : 'Choose your options'} icon="list"
              subtitle={hi ? 'हम आपको तुरंत कीमत और उसका हिसाब दिखाएँगे।' : 'We show you the price and how it is worked out straight away.'} />
            <CardBody>
              <BuyForm plan={v.plan} addOns={v.addOns} prefill={v.prefill} today={v.today} requestKey={randomUUID()} locale={locale} />
            </CardBody>
          </Card>
        </div>

        <aside className="cp-side">
          <Card tone="accent">
            <CardHeader title={hi ? 'सालाना कीमत, शुरुआत' : 'Yearly price from'} icon="rupee" level={3} />
            <CardBody className="pg-stack">
              <span className="pl-due__amount"><Amount paise={v.example.totalPaise} locale={locale} /></span>
              <span className="pg-small pg-muted">{hi ? 'उदाहरण: ' : 'Example: '}{t(v.example.assumption, hi)}</span>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={hi ? 'मुख्य बातें' : 'Key points'} icon="info" level={3} />
            <CardBody>
              <ul className="pl-list">
                {f.line === 'health' ? (
                  <>
                    <li>{hi ? `कमरे का किराया: बीमा राशि का ${f.roomRentPercentPerDay}% प्रति दिन तक` : `Room rent up to ${f.roomRentPercentPerDay}% of sum insured a day`}</li>
                    <li>{f.copayPercent ? (hi ? `हर क्लेम का ${f.copayPercent}% आप देते हैं` : `You pay ${f.copayPercent}% of each claim`) : (hi ? `${f.seniorCopay.fromAge} साल से पहले कोई सह-भुगतान नहीं` : `No co-pay before age ${f.seniorCopay.fromAge}`)}</li>
                    <li>{hi ? `बीमारी के लिए पहले ${f.waiting.initialDays} दिन प्रतीक्षा; दुर्घटना पहले दिन से` : `${f.waiting.initialDays} days wait for illness; accidents from day one`}</li>
                    <li>{hi ? `पहले से मौजूद बीमारी: ${monthsText(f.waiting.pedMonths, hi)} बाद` : `Conditions you already have: after ${monthsText(f.waiting.pedMonths, hi)}`}</li>
                    <li>{hi ? `हर बिना-क्लेम साल पर +${f.bonus.stepPercent}% बोनस, अधिकतम ${f.bonus.capPercent}%` : `+${f.bonus.stepPercent}% bonus for each claim-free year, up to ${f.bonus.capPercent}%`}</li>
                  </>
                ) : (
                  <>
                    <li>{f.ownDamage ? (hi ? 'आपकी कार का नुकसान और चोरी कवर' : 'Damage to and theft of your car covered') : (hi ? 'आपकी अपनी कार कवर नहीं है' : 'Your own car is not covered')}</li>
                    <li>{hi ? 'दूसरों को चोट: कानून के अनुसार बिना सीमा' : 'Injury to others: no limit, as the law sets'}</li>
                    {f.ncbApplies ? <li>{hi ? 'पिछली पॉलिसी का नो-क्लेम बोनस साथ आता है' : 'Your no-claim bonus from your current policy comes with you'}</li> : null}
                  </>
                )}
                <li>{hi ? 'पॉलिसी मिलने के 30 दिन के भीतर रद्द करें, तो प्रीमियम वापस (फ़्री लुक)' : 'Cancel within 30 days of getting the policy for a refund (free look)'}</li>
              </ul>
            </CardBody>
          </Card>
          <div><ButtonLink href="/c/plans/compare" size="sm" variant="link" icon="scale">{hi ? 'दूसरे प्लान से तुलना करें' : 'Compare with other plans'}</ButtonLink></div>
        </aside>
      </div>
    </div>
  );
}
