// C2 Home dashboard: summary stats, policy cards with usage, open-claim tracker, renewal, recent activity and help.
import Link from 'next/link';
import { requirePortal } from '@/server/portal';
import { clockOffsetMs } from '@/server/clock';
import { read } from '@/server/command';
import { customerDashboard, type PolicyCard } from '@/server/read/customer';
import { customerOverview, type CustomerOverview } from '@/server/read/customer-overview';
import { renewalCtas, type RenewalCta } from '@/server/domain/renewals/checkout';
import { randomUUID } from 'node:crypto';
import { OneStepRenew } from './renew/OneStepRenew';
import { getLocale, formatDate, getDictionary } from '@/i18n';
import {
  PageHeader, Card, CardHeader, CardBody, StatTile, Meter, Timeline, StatusChip, ClaimStatusChip, PromiseClock, Amount, ButtonLink, EmptyState, Alert, Icon,
  type StatusTone, type IconName,
} from '@/ui';
import type { ClaimStatus } from '@/server/core/types';
import { localTitle } from '@/app/c/_components/page-title';
import { slaLabel } from '../_shell/sla-labels';

export const generateMetadata = () => localTitle('Home', 'होम');
export const dynamic = 'force-dynamic';

const POLICY_TONE: Record<string, StatusTone> = { active: 'good', grace: 'warning', lapsed: 'critical', renewed: 'info', expired: 'neutral', cancelled: 'neutral', ported_out: 'neutral' };

const COPY = {
  en: {
    title: 'Your cover at a glance', greet: 'Hello', policies: 'Your policies', claims: 'Claims in progress', none: 'No claims in progress',
    noneBody: 'If something happens, you can start a claim in a few minutes. We will tell you what we need up front.',
    startClaim: 'Start a claim', renew: 'Renew', findHospital: 'Find a hospital or garage', sumInsured: 'Sum insured', bonus: 'Bonus earned',
    renewIn: (d: number) => (d > 0 ? `Renewal due in ${d} day${d === 1 ? '' : 's'}` : d === 0 ? 'Renewal due today' : `Renewal was due ${-d} day${d === -1 ? '' : 's'} ago`),
    ends: 'Cover ends', track: 'Track claim', with: 'With', pending: (n: number) => `${n} thing${n === 1 ? '' : 's'} need${n === 1 ? 's' : ''} your attention`,
    pendingBody: 'A claim is waiting for a document from you. Upload it to keep things moving.', unread: (n: number) => `${n} unread message${n === 1 ? '' : 's'}`,
    quick: 'Quick actions', noPolicies: 'No policies found on your account.',
    kpiPolicies: 'Active policies', kpiOf: (n: number) => `${n} on your account`, kpiCover: 'Total cover', kpiCoverHint: 'Sum insured across active policies',
    kpiClaims: 'Open claims', kpiClaimsHint: (n: number) => `${n} settled so far`, kpiRenewal: 'Next renewal', kpiNoRenewal: 'Nothing due', kpiNoRenewalHint: 'No renewal is open right now',
    kpiDays: (d: number) => (d > 0 ? `In ${d} day${d === 1 ? '' : 's'}` : d === 0 ? 'Due today' : `${-d} day${d === -1 ? '' : 's'} overdue`),
    usedLabel: 'Paid out against cover', usedHint: (n: number) => `${n} claim${n === 1 ? '' : 's'} on this policy`,
    renewalTitle: 'Renewal', renewalBody: 'Renew early to keep your benefits and bonus running without a break.', renewalNone: 'No renewal is open. We will remind you before your cover ends.',
    reviewRenewal: 'Review and renew',
    specialist: (name: string | null) => (name ? `${name} will help you with this renewal.` : 'A specialist from our team will help you with this renewal.'),
    activity: 'Recent activity', activityNone: 'Nothing new yet. Updates on your claims and messages show here.',
    allClaims: 'All claims', allMessages: 'All messages', newMessage: 'New message', claimUpdated: 'Claim updated',
    summary: 'Your numbers', paidOut: 'Paid to you so far', yearlyPremium: 'Yearly premium, active policies',
    quickHint: { claim: 'Takes a few minutes', renew: 'Review and pay', hospital: 'Cashless network', docs: 'Keep your record current' },
    docs: 'Update health details',
    helpTitle: 'Need a hand?', helpBody: 'Ask the assistant, read the claim guides, or raise a complaint. We reply in plain words.', help: 'Open help',
    status: { active: 'Active', grace: 'In grace period', lapsed: 'Lapsed', renewed: 'Renewed', expired: 'Expired', cancelled: 'Cancelled', ported_out: 'Moved to another insurer' } as Record<string, string>,
  },
  hi: {
    title: 'आपका कवर एक नज़र में', greet: 'नमस्ते', policies: 'आपकी पॉलिसियाँ', claims: 'चल रहे क्लेम', none: 'कोई क्लेम नहीं चल रहा',
    noneBody: 'कुछ होने पर आप कुछ ही मिनटों में क्लेम शुरू कर सकते हैं। हम पहले ही बता देंगे कि क्या चाहिए।',
    startClaim: 'क्लेम शुरू करें', renew: 'रिन्यू करें', findHospital: 'अस्पताल या गैराज खोजें', sumInsured: 'बीमा राशि', bonus: 'अर्जित बोनस',
    renewIn: (d: number) => (d > 0 ? `${d} दिन में रिन्यूअल` : d === 0 ? 'आज रिन्यूअल है' : `रिन्यूअल ${-d} दिन पहले था`),
    ends: 'कवर समाप्त', track: 'क्लेम ट्रैक करें', with: 'किसके पास', pending: (n: number) => `${n} काम आपके ध्यान के लिए`,
    pendingBody: 'एक क्लेम आपके दस्तावेज़ का इंतज़ार कर रहा है। उसे अपलोड करें।', unread: (n: number) => `${n} अपठित संदेश`,
    quick: 'त्वरित कार्य', noPolicies: 'आपके खाते पर कोई पॉलिसी नहीं मिली।',
    kpiPolicies: 'सक्रिय पॉलिसियाँ', kpiOf: (n: number) => `आपके खाते पर ${n}`, kpiCover: 'कुल कवर', kpiCoverHint: 'सक्रिय पॉलिसियों की कुल बीमा राशि',
    kpiClaims: 'खुले क्लेम', kpiClaimsHint: (n: number) => `अब तक ${n} निपटे`, kpiRenewal: 'अगला रिन्यूअल', kpiNoRenewal: 'कुछ बाकी नहीं', kpiNoRenewalHint: 'अभी कोई रिन्यूअल खुला नहीं है',
    kpiDays: (d: number) => (d > 0 ? `${d} दिन में` : d === 0 ? 'आज देय' : `${-d} दिन की देरी`),
    usedLabel: 'कवर के मुकाबले भुगतान', usedHint: (n: number) => `इस पॉलिसी पर ${n} क्लेम`,
    renewalTitle: 'रिन्यूअल', renewalBody: 'जल्दी रिन्यू करें ताकि आपके लाभ और बोनस बिना रुकावट चलते रहें।', renewalNone: 'कोई रिन्यूअल खुला नहीं है। कवर खत्म होने से पहले हम याद दिलाएँगे।',
    reviewRenewal: 'देखें और रिन्यू करें',
    specialist: (name: string | null) => (name ? `${name} इस रिन्यूअल में आपकी मदद करेंगे।` : 'हमारी टीम का एक विशेषज्ञ इस रिन्यूअल में आपकी मदद करेगा।'),
    activity: 'हाल की गतिविधि', activityNone: 'अभी कुछ नया नहीं। क्लेम और संदेशों के अपडेट यहाँ दिखेंगे।',
    allClaims: 'सभी क्लेम', allMessages: 'सभी संदेश', newMessage: 'नया संदेश', claimUpdated: 'क्लेम अपडेट हुआ',
    summary: 'आपके आँकड़े', paidOut: 'अब तक आपको मिला भुगतान', yearlyPremium: 'सक्रिय पॉलिसियों का वार्षिक प्रीमियम',
    quickHint: { claim: 'कुछ ही मिनट', renew: 'देखें और भुगतान करें', hospital: 'कैशलेस नेटवर्क', docs: 'रिकॉर्ड अद्यतन रखें' },
    docs: 'स्वास्थ्य जानकारी अपडेट',
    helpTitle: 'मदद चाहिए?', helpBody: 'सहायक से पूछें, क्लेम गाइड पढ़ें या शिकायत दर्ज करें। हम सरल शब्दों में जवाब देते हैं।', help: 'मदद खोलें',
    status: { active: 'सक्रिय', grace: 'ग्रेस अवधि में', lapsed: 'लैप्स', renewed: 'रिन्यू हुई', expired: 'समाप्त', cancelled: 'रद्द', ported_out: 'दूसरे बीमाकर्ता को गई' } as Record<string, string>,
  },
} as const;

type Copy = (typeof COPY)['en' | 'hi'];

export default async function CustomerHome() {
  const actor = await requirePortal('customer');
  const locale = await getLocale();
  const t = COPY[locale];
  const { data, overview, offsetMs, ctas } = await read(async (db, at) => {
    const [data, overview, offsetMs, ctas] = await Promise.all([
      customerDashboard(db, actor, at), customerOverview(db, actor, at), clockOffsetMs(),
      actor.partyId ? renewalCtas(db, actor.partyId, at) : Promise.resolve({} as Record<string, RenewalCta>),
    ]);
    return { data, overview, offsetMs, ctas };
  });
  const firstName = actor.name.split(' ')[0];
  const labels = getDictionary(locale).claimStatus;
  const usage = new Map(overview.usage.map((u) => [u.policyNo, u]));
  const renewal = overview.nextRenewal;
  const renewalCta = renewal ? ctas[renewal.renewalNo] : undefined;

  return (
    <div className="pg">
      <PageHeader
        eyebrow={`${t.greet}, ${firstName}`} title={t.title}
        meta={data.unreadNotifications ? <Link href="/c/notifications">{t.unread(data.unreadNotifications)}</Link> : undefined}
        actions={<ButtonLink href="/c/claims/new" icon="plus">{t.startClaim}</ButtonLink>}
      />

      {data.pendingActions > 0 ? (
        <Alert tone="warning" title={t.pending(data.pendingActions)} actions={<ButtonLink href="/c/claims" size="sm" variant="secondary">{t.track}</ButtonLink>}>
          {t.pendingBody}
        </Alert>
      ) : null}

      <section aria-label={t.summary} className="cp-kpis">
        <StatTile icon="umbrella" label={t.kpiPolicies} value={overview.totals.activePolicies} hint={t.kpiOf(overview.totals.totalPolicies)} href="/c/policies" />
        <StatTile icon="shield-check" label={t.kpiCover} value={<Amount paise={overview.totals.activeSumInsuredPaise} locale={locale} size="lg" />} hint={t.kpiCoverHint} />
        <StatTile icon="file-text" label={t.kpiClaims} value={overview.totals.claimsOpen} tone={data.pendingActions > 0 ? 'warning' : undefined} hint={t.kpiClaimsHint(overview.totals.claimsSettled)} href="/c/claims" />
        <StatTile
          icon="refresh" label={t.kpiRenewal} href="/c/renew"
          value={renewal ? formatDate(renewal.dueDate, locale) : t.kpiNoRenewal}
          tone={renewal ? (renewal.daysToRenewal < 0 ? 'critical' : renewal.daysToRenewal <= 30 ? 'warning' : undefined) : undefined}
          hint={renewal ? `${renewal.plan} · ${t.kpiDays(renewal.daysToRenewal)}` : t.kpiNoRenewalHint}
        />
      </section>

      <div className="cp-cols cp-cols--stack">
        <div className="pg-stack pg-stack--loose">
          <section aria-labelledby="policies-title" className="pg-stack">
            <h2 id="policies-title" className="pg-section-title">{t.policies}</h2>
            {data.policies.length ? (
              <ul className="cp-grid" role="list">
                {data.policies.map((p) => <li key={p.id}><PolicyTile p={p} usage={usage.get(p.policyNo)} locale={locale} t={t} /></li>)}
              </ul>
            ) : <EmptyState title={t.noPolicies} icon="umbrella" headingLevel={3} />}
          </section>

          <Card>
            <CardHeader title={t.claims} icon="file-text" actions={<ButtonLink href="/c/claims" size="sm" variant="ghost">{t.allClaims}</ButtonLink>} />
            <CardBody>
              {data.openClaims.length ? (
                <ul className="pg-list pg-list--divided" role="list">
                  {data.openClaims.map((c) => (
                    <li key={c.claimNo} className="pg-stack pg-stack--tight">
                      <div className="pg-cluster pg-cluster--between">
                        <Link href={`/c/claims/${c.claimNo}`} className="pg-linkcard__title">{c.claimNo} · {c.line === 'health' ? (locale === 'hi' ? 'स्वास्थ्य' : 'Health') : (locale === 'hi' ? 'मोटर' : 'Motor')}</Link>
                        <ClaimStatusChip status={c.status} audience="customer" locale={locale} size="sm" />
                      </div>
                      {c.slaDueAt && c.slaStartedAt ? (
                        <PromiseClock startedAt={c.slaStartedAt} dueAt={c.slaDueAt} pausedAt={c.slaPausedAt} label={slaLabel(c.slaCode, locale)} serverNowOffsetMs={offsetMs} compact reassure locale={locale} />
                      ) : null}
                      <span className="pg-small pg-muted">{t.with}: {c.holder ?? (locale === 'hi' ? 'हमारी क्लेम टीम' : 'Our claims team')}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState compact title={t.none} body={t.noneBody} icon="check-circle" headingLevel={3} action={<ButtonLink href="/c/claims/new" size="sm">{t.startClaim}</ButtonLink>} />
              )}
            </CardBody>
          </Card>
        </div>

        <aside className="cp-side" aria-label={t.activity}>
          <Card tone={renewal ? 'accent' : 'default'}>
            <CardHeader title={t.renewalTitle} icon="refresh" level={3} />
            <CardBody className="pg-stack">
              {renewal ? (
                <>
                  <p className="pg-section-title">{renewal.plan}</p>
                  <p>{t.kpiDays(renewal.daysToRenewal)} · {formatDate(renewal.dueDate, locale)}</p>
                  <p className="pg-small pg-muted">{t.renewalBody}</p>
                  {renewalCta && (renewalCta.riskClass === 'red' || renewalCta.riskClass === 'amber') ? (
                    <p className="pg-small">{t.specialist(renewalCta.specialist)}</p>
                  ) : null}
                  <div className="pg-actions">
                    <ButtonLink href={renewal.status === 'paid' ? `/c/renew/${renewal.renewalNo}/done` : `/c/renew/${renewal.renewalNo}`} size="sm" icon="refresh"
                      variant={renewalCta?.oneStep ? 'secondary' : 'primary'}>{t.reviewRenewal}</ButtonLink>
                    {renewalCta?.oneStep ? (
                      <OneStepRenew renewalNo={renewal.renewalNo} quoteId={renewalCta.oneStep.quoteId} amountPaise={renewalCta.oneStep.amountPaise}
                        method={renewalCta.oneStep.method} requestKey={randomUUID()} plan={renewal.plan} locale={locale} />
                    ) : null}
                  </div>
                </>
              ) : <p className="pg-muted">{t.renewalNone}</p>}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t.activity} icon="history" level={3} actions={<Link className="pg-small" href="/c/notifications">{t.allMessages}</Link>} />
            <CardBody>
              {overview.activity.length ? (
                <Timeline label={t.activity} locale={locale} items={overview.activity.map((a, i) => ({
                  id: a.id, at: a.at, state: i === 0 ? 'current' : 'done',
                  title: a.kind === 'claim'
                    ? <Link href={`/c/claims/${a.ref}`}>{a.ref}: {labels[a.label as ClaimStatus] ?? t.claimUpdated}</Link>
                    : (a.label || t.newMessage),
                }))} />
              ) : <EmptyState compact title={t.activityNone} icon="history" headingLevel={4} />}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t.quick} icon="zap" level={3} />
            <CardBody>
              <ul className="cp-quick" role="list">
                <QuickLink href="/c/claims/new" icon="plus" label={t.startClaim} hint={t.quickHint.claim} />
                <QuickLink href="/c/renew" icon="refresh" label={t.renew} hint={t.quickHint.renew} />
                <QuickLink href="/c/network" icon="map-pin" label={t.findHospital} hint={t.quickHint.hospital} />
                <QuickLink href="/c/disclosures" icon="heart-pulse" label={t.docs} hint={t.quickHint.docs} />
              </ul>
            </CardBody>
          </Card>

          <Card tone="muted">
            <CardHeader title={t.helpTitle} icon="help" level={3} />
            <CardBody className="pg-stack">
              <p className="pg-muted">{t.helpBody}</p>
              <div><ButtonLink href="/c/help" size="sm" variant="secondary">{t.help}</ButtonLink></div>
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function QuickLink({ href, icon, label, hint }: { href: string; icon: IconName; label: string; hint: string }) {
  return (
    <li>
      <Link href={href} className="cp-quick__item">
        <span className="cp-quick__icon"><Icon name={icon} size={18} /></span>
        <span className="cp-quick__text"><span className="cp-quick__label">{label}</span><span className="cp-quick__hint">{hint}</span></span>
      </Link>
    </li>
  );
}

function PolicyTile({ p, usage, locale, t }: { p: PolicyCard; usage: CustomerOverview['usage'][number] | undefined; locale: 'en' | 'hi'; t: Copy }) {
  const pct = usage && usage.sumInsuredPaise > 0 ? Math.min(100, Math.round((usage.paidPaise / usage.sumInsuredPaise) * 100)) : 0;
  return (
    <Link href={`/c/policies/${p.policyNo}`} className="cp-policy">
      <div className="cp-policy__top">
        <span className="cp-policy__id">
          <span className="cp-policy__icon"><Icon name={p.line === 'health' ? 'heart-pulse' : 'car'} size={20} /></span>
          <span className="pg-stack pg-stack--tight">
            <span className="cp-policy__name">{p.plan}</span>
            <span className="pg-small pg-muted pg-num">{p.policyNo}</span>
          </span>
        </span>
        <StatusChip tone={POLICY_TONE[p.status] ?? 'neutral'} size="sm">{t.status[p.status] ?? p.status}</StatusChip>
      </div>
      <div className="cp-policy__figure">
        <span className="pg-small pg-muted">{t.sumInsured}</span>
        <span className="cp-policy__big"><Amount paise={p.sumInsuredPaise} locale={locale} strong size="lg" /></span>
      </div>
      {p.bonusPaise > 0 ? (
        <div className="cp-policy__figure"><span className="pg-small pg-muted">{t.bonus}</span><Amount paise={p.bonusPaise} locale={locale} variant="payable" /></div>
      ) : null}
      {usage ? <Meter value={pct} label={t.usedLabel} tone="good" bands={[{ upTo: 100, label: '%' }]} locale={locale} hint={t.usedHint(usage.claimCount)} /> : null}
      <div className="cp-policy__foot">
        {p.daysToRenewal !== null && p.renewalNo ? (
          <StatusChip tone={p.daysToRenewal < 0 ? 'critical' : p.daysToRenewal <= 30 ? 'warning' : 'info'} icon="refresh" size="sm">{t.renewIn(p.daysToRenewal)}</StatusChip>
        ) : (
          <span>{t.ends} {formatDate(p.periodEnd, locale)}</span>
        )}
        <Icon name="arrow-right" size={16} />
      </div>
    </Link>
  );
}
