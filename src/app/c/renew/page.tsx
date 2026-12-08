import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { formatDate, getLocale, type Locale } from '@/i18n';
import { now as clockNow } from '@/server/clock';
import { read } from '@/server/command';
import { renewalCtas, type RenewalCta } from '@/server/domain/renewals/checkout';
import { requirePortal } from '@/server/portal';
import { customerRenewals, type RenewalCard } from '@/server/read/customer';
import { Amount, ButtonLink, Card, CardBody, CardHeader, EmptyState, Icon, KeyValue, PageHeader, RenewalStatusChip, StatTile, StatusChip } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';
import { OneStepRenew } from './OneStepRenew';

export const generateMetadata = () => localTitle('Renewals', 'रिन्यूअल');
export const dynamic = 'force-dynamic';

const DAY = 86_400_000;

/** Card actions: the checkout link, the one-step green path when offered, or the named specialist for red and amber. */
function RenewalActions({ renewal, cta, locale }: { renewal: RenewalCard; cta: RenewalCta | undefined; locale: Locale }) {
  const hi = locale === 'hi';
  const href = `/c/renew/${renewal.renewalNo}`;
  const label = renewal.status === 'lapsed' ? (hi ? 'पुनः चालू करने का तरीका' : 'How to reinstate')
    : renewal.status === 'referred' ? (hi ? 'स्थिति देखें' : 'See the status')
      : renewal.status === 'paid' ? (hi ? 'रसीद देखें' : 'View receipt')
        : (hi ? 'देखें और रिन्यू करें' : 'Review and renew');
  const specialist = cta && (cta.riskClass === 'red' || cta.riskClass === 'amber');
  return (
    <div className="pg-stack pg-stack--tight">
      {specialist ? (
        <p className="pg-small pg-muted">
          <Icon name="user" size={14} />{' '}
          {cta.specialist
            ? (hi ? `${cta.specialist} इस रिन्यूअल में आपकी मदद करेंगे।` : `${cta.specialist} will help you with this renewal.`)
            : (hi ? 'हमारी टीम का एक विशेषज्ञ इस रिन्यूअल में आपकी मदद करेगा।' : 'A specialist from our team will help you with this renewal.')}
        </p>
      ) : null}
      <div className="pg-actions">
        <ButtonLink href={renewal.status === 'paid' ? `${href}/done` : href} size="sm" variant={cta?.oneStep ? 'secondary' : 'primary'} iconEnd="arrow-right">{label}</ButtonLink>
        {cta?.oneStep ? (
          <OneStepRenew renewalNo={renewal.renewalNo} quoteId={cta.oneStep.quoteId} amountPaise={cta.oneStep.amountPaise} method={cta.oneStep.method}
            requestKey={randomUUID()} plan={renewal.plan} locale={locale} />
        ) : null}
        <ButtonLink href={`/c/policies/${renewal.policyNo}`} size="sm" variant="link">{hi ? 'पॉलिसी देखें' : 'View policy'}</ButtonLink>
      </div>
    </div>
  );
}

export default async function RenewalsPage() {
  const actor = await requirePortal('customer');
  const [locale, { renewals, ctas }, nowDate] = await Promise.all([
    getLocale(),
    read(async (db, at) => {
      const [renewals, ctas] = await Promise.all([customerRenewals(db, actor), actor.partyId ? renewalCtas(db, actor.partyId, at) : Promise.resolve({} as Record<string, RenewalCta>)]);
      return { renewals, ctas };
    }),
    clockNow(),
  ]);
  const hi = locale === 'hi';
  const nowMs = nowDate.getTime();
  const daysTo = (due: string) => Math.ceil((Date.parse(due) - nowMs) / DAY);
  const next = renewals[0];
  const quoted = renewals.reduce((n, r) => n + (r.premiumPaise ?? 0), 0);
  const nextDays = next ? daysTo(next.dueDate) : null;
  const benefits: Array<[Parameters<typeof Icon>[0]['name'], string, string]> = hi
    ? [['trend-up', 'बोनस बना रहता है', 'समय पर रिन्यू करने पर आपका संचित बोनस या नो-क्लेम बोनस जुड़ा रहता है।'], ['shield-check', 'प्रतीक्षा अवधि नहीं टूटती', 'लगातार कवर का मतलब पुरानी प्रतीक्षा अवधियों का लाभ बना रहना है।'], ['clock', 'ग्रेस अवधि', 'देर होने पर भी कुछ समय की छूट मिलती है, पर कवर में बीच में रुकावट आ सकती है।']]
    : [['trend-up', 'Your bonus carries on', 'Renew on time and your cumulative or no-claim bonus stays with you.'], ['shield-check', 'Waiting periods keep counting', 'Continuous cover means the waiting periods you have served stay served.'], ['clock', 'A grace period exists', 'Paying late is allowed for a short while, but cover can have a gap.']];
  return (
    <div className="pg">
      <PageHeader title={hi ? 'आपके रिन्यूअल' : 'Your renewals'} subtitle={hi ? 'हर पॉलिसी की अगली देय तारीख और प्रस्तावित प्रीमियम।' : 'The next due date and quoted premium for each policy.'} />
      {renewals.length ? (
        <section className="cp-kpis" aria-label={hi ? 'सारांश' : 'Summary'}>
          <StatTile icon="refresh" label={hi ? 'खुले रिन्यूअल' : 'Open renewals'} value={renewals.length} />
          <StatTile icon="calendar" label={hi ? 'अगली देय तारीख' : 'Next due'} value={formatDate(next.dueDate, locale)}
            tone={nextDays !== null ? (nextDays < 0 ? 'critical' : nextDays <= 30 ? 'warning' : undefined) : undefined}
            hint={nextDays === null ? undefined : nextDays >= 0 ? (hi ? `${nextDays} दिन बाकी` : `${nextDays} day${nextDays === 1 ? '' : 's'} left`) : (hi ? `${-nextDays} दिन की देरी` : `${-nextDays} day${nextDays === -1 ? '' : 's'} overdue`)} />
          <StatTile icon="rupee" label={hi ? 'कुल प्रस्तावित प्रीमियम' : 'Total quoted premium'} value={quoted > 0 ? <Amount paise={quoted} locale={locale} size="lg" /> : '-'} hint={hi ? 'सभी खुले रिन्यूअल' : 'Across open renewals'} />
        </section>
      ) : null}

      <div className="cp-cols cp-cols--stack">
        {renewals.length ? (
          <ul className="cp-grid cp-grid--lg" role="list">
            {renewals.map((renewal) => {
              const d = daysTo(renewal.dueDate);
              const delta = renewal.premiumPaise !== null && renewal.lastYearPaise !== null ? renewal.premiumPaise - renewal.lastYearPaise : null;
              return (
                <li key={renewal.renewalNo}>
                  <Card>
                    <CardHeader level={2} icon={renewal.line === 'health' ? 'heart-pulse' : 'car'} title={<Link href={`/c/policies/${renewal.policyNo}`}>{renewal.plan}</Link>}
                      subtitle={<span className="pg-num">{renewal.renewalNo}</span>} actions={<RenewalStatusChip status={renewal.status} locale={locale} size="sm" />} />
                    <CardBody className="pg-stack">
                      <StatusChip tone={d < 0 ? 'critical' : d <= 30 ? 'warning' : 'info'} icon="clock" size="sm">
                        {d > 0 ? (hi ? `${d} दिन में देय` : `Due in ${d} day${d === 1 ? '' : 's'}`) : d === 0 ? (hi ? 'आज देय' : 'Due today') : (hi ? `${-d} दिन की देरी` : `${-d} day${d === -1 ? '' : 's'} overdue`)}
                      </StatusChip>
                      <KeyValue items={[
                        { label: hi ? 'रिन्यूअल की तारीख' : 'Renewal due', value: formatDate(renewal.dueDate, locale) },
                        ...(renewal.premiumPaise !== null ? [{ label: hi ? 'मौजूदा प्रीमियम' : 'Quoted premium', value: <Amount paise={renewal.premiumPaise} locale={locale} strong /> }] : []),
                        ...(renewal.lastYearPaise !== null ? [{ label: hi ? 'पिछला प्रीमियम' : 'Previous premium', value: <Amount paise={renewal.lastYearPaise} locale={locale} /> }] : []),
                        ...(delta !== null ? [{ label: hi ? 'बदलाव' : 'Change', value: delta === 0 ? (hi ? 'कोई बदलाव नहीं' : 'No change') : <Amount paise={Math.abs(delta)} locale={locale} sign={delta > 0 ? 'plus' : 'minus'} /> }] : []),
                      ]} />
                      <RenewalActions renewal={renewal} cta={ctas[renewal.renewalNo]} locale={locale} />
                    </CardBody>
                  </Card>
                </li>
              );
            })}
          </ul>
        ) : <EmptyState title={hi ? 'कोई रिन्यूअल बाकी नहीं है' : 'No renewals due'} body={hi ? 'रिन्यूअल का समय आने पर हम आपको पहले बता देंगे। तब तक आप अपनी पॉलिसियाँ देख सकते हैं।' : 'We will tell you before a renewal falls due. Until then, you can look over your policies.'} icon="refresh" action={<ButtonLink href="/c/policies" size="sm">{hi ? 'पॉलिसियाँ देखें' : 'View policies'}</ButtonLink>} />}

        <aside className="cp-side">
          <Card tone="muted">
            <CardHeader title={hi ? 'समय पर रिन्यू क्यों' : 'Why renew on time'} icon="info" level={3} />
            <CardBody>
              <ul className="cp-points" role="list">
                {benefits.map(([icon, title, body]) => (
                  <li key={title}><Icon name={icon} size={18} className="cp-points__icon" /><span className="cp-points__body"><span className="cp-points__title">{title}</span><span className="pg-small pg-muted">{body}</span></span></li>
                ))}
              </ul>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={hi ? 'ऑटो-डेबिट' : 'Auto-debit'} icon="bank" level={3} />
            <CardBody className="pg-stack">
              <p className="pg-muted">{hi ? 'ऑटो-डेबिट से भुगतान छूटता नहीं। हर डेबिट से कम से कम 24 घंटे पहले हम सूचना देते हैं।' : 'Auto-debit means you never miss a payment. We notify you at least 24 hours before each debit.'}</p>
              <div><ButtonLink href="/c/payments" size="sm" variant="secondary">{hi ? 'मैंडेट देखें' : 'View mandates'}</ButtonLink></div>
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
