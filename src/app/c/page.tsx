// C2 Home dashboard: policy cards with status, renewal countdown, open-claim tracker, quick actions.
import type { Metadata } from 'next';
import Link from 'next/link';
import { requirePortal } from '@/server/portal';
import { clockOffsetMs } from '@/server/clock';
import { read } from '@/server/command';
import { customerDashboard, type PolicyCard } from '@/server/read/customer';
import { getLocale, formatDate } from '@/i18n';
import {
  PageHeader, Card, CardHeader, CardBody, StatusChip, ClaimStatusChip, PromiseClock, Amount, ButtonLink, EmptyState, Alert, Icon, type StatusTone,
} from '@/ui';
import { slaLabel } from '../_shell/sla-labels';

export const metadata: Metadata = { title: 'Home' };
export const dynamic = 'force-dynamic';

const POLICY_TONE: Record<string, StatusTone> = { active: 'good', grace: 'warning', lapsed: 'critical', renewed: 'info', expired: 'neutral', cancelled: 'neutral', ported_out: 'neutral' };

const COPY = {
  en: {
    title: 'Your cover at a glance', greet: 'Hello', policies: 'Your policies', claims: 'Claims in progress', none: 'No claims in progress',
    noneBody: 'If something happens, you can start a claim in a few minutes. We will tell you what we need up front.',
    startClaim: 'Start a claim', renew: 'Renew', findHospital: 'Find a hospital or garage', sumInsured: 'Sum insured', bonus: 'Bonus earned',
    renewIn: (d: number) => (d > 0 ? `Renewal due in ${d} day${d === 1 ? '' : 's'}` : d === 0 ? 'Renewal due today' : `Renewal was due ${-d} day${d === -1 ? '' : 's'} ago`),
    ends: 'Cover ends', viewPolicy: 'View policy', track: 'Track claim', with: 'With', pending: (n: number) => `${n} thing${n === 1 ? '' : 's'} need${n === 1 ? 's' : ''} your attention`,
    pendingBody: 'A claim is waiting for a document from you. Upload it to keep things moving.', unread: (n: number) => `${n} unread message${n === 1 ? '' : 's'}`,
    quick: 'Quick actions', sample: 'Sample data · every name, number and amount here is invented for the demo.', noPolicies: 'No policies found on your account.',
    status: { active: 'Active', grace: 'In grace period', lapsed: 'Lapsed', renewed: 'Renewed', expired: 'Expired', cancelled: 'Cancelled', ported_out: 'Moved to another insurer' } as Record<string, string>,
  },
  hi: {
    title: 'आपका कवर एक नज़र में', greet: 'नमस्ते', policies: 'आपकी पॉलिसियाँ', claims: 'चल रहे क्लेम', none: 'कोई क्लेम नहीं चल रहा',
    noneBody: 'कुछ होने पर आप कुछ ही मिनटों में क्लेम शुरू कर सकते हैं। हम पहले ही बता देंगे कि क्या चाहिए।',
    startClaim: 'क्लेम शुरू करें', renew: 'रिन्यू करें', findHospital: 'अस्पताल या गैराज खोजें', sumInsured: 'बीमा राशि', bonus: 'अर्जित बोनस',
    renewIn: (d: number) => (d > 0 ? `${d} दिन में रिन्यूअल` : d === 0 ? 'आज रिन्यूअल है' : `रिन्यूअल ${-d} दिन पहले था`),
    ends: 'कवर समाप्त', viewPolicy: 'पॉलिसी देखें', track: 'क्लेम ट्रैक करें', with: 'किसके पास', pending: (n: number) => `${n} काम आपके ध्यान के लिए`,
    pendingBody: 'एक क्लेम आपके दस्तावेज़ का इंतज़ार कर रहा है। उसे अपलोड करें।', unread: (n: number) => `${n} अपठित संदेश`,
    quick: 'त्वरित कार्य', sample: 'नमूना डेटा · यहाँ हर नाम, नंबर और राशि डेमो के लिए बनाई गई है।', noPolicies: 'आपके खाते पर कोई पॉलिसी नहीं मिली।',
    status: { active: 'सक्रिय', grace: 'ग्रेस अवधि में', lapsed: 'लैप्स', renewed: 'रिन्यू हुई', expired: 'समाप्त', cancelled: 'रद्द', ported_out: 'दूसरे बीमाकर्ता को गई' } as Record<string, string>,
  },
} as const;

export default async function CustomerHome() {
  const actor = await requirePortal('customer');
  const locale = await getLocale();
  const t = COPY[locale];
  const { data, offsetMs } = await read(async (db, at) => ({ data: await customerDashboard(db, actor, at), offsetMs: await clockOffsetMs() }));
  const firstName = actor.name.split(' ')[0];

  return (
    <div className="pg">
      <PageHeader eyebrow={`${t.greet}, ${firstName}`} title={t.title} meta={data.unreadNotifications ? <Link href="/c/notifications">{t.unread(data.unreadNotifications)}</Link> : undefined} />

      {data.pendingActions > 0 ? (
        <Alert tone="warning" title={t.pending(data.pendingActions)} actions={<ButtonLink href="/c/claims" size="sm" variant="secondary">{t.track}</ButtonLink>}>
          {t.pendingBody}
        </Alert>
      ) : null}

      <section aria-labelledby="quick-actions" className="pg-stack">
        <h2 id="quick-actions" className="visually-hidden">{t.quick}</h2>
        <div className="pg-actions">
          <ButtonLink href="/c/claims/new" icon="plus">{t.startClaim}</ButtonLink>
          <ButtonLink href="/c/renew" variant="secondary" icon="refresh">{t.renew}</ButtonLink>
          <ButtonLink href="/c/network" variant="secondary" icon="map-pin">{t.findHospital}</ButtonLink>
        </div>
      </section>

      <section aria-labelledby="policies-title" className="pg-stack">
        <h2 id="policies-title" className="pg-section-title">{t.policies}</h2>
        {data.policies.length ? (
          <ul className="pg-grid" role="list">
            {data.policies.map((p) => <li key={p.id}><PolicyTile p={p} locale={locale} t={t} /></li>)}
          </ul>
        ) : <EmptyState title={t.noPolicies} icon="umbrella" headingLevel={3} />}
      </section>

      <Card>
        <CardHeader title={t.claims} icon="file-text" />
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
      <p className="pg-sample">{t.sample}</p>
    </div>
  );
}

function PolicyTile({ p, locale, t }: { p: PolicyCard; locale: 'en' | 'hi'; t: (typeof COPY)['en' | 'hi'] }) {
  return (
    <Link href={`/c/policies/${p.policyNo}`} className="pg-linkcard">
      <div className="pg-linkcard__row">
        <span className="pg-cluster"><Icon name={p.line === 'health' ? 'heart-pulse' : 'car'} size={18} /><span className="pg-linkcard__title">{p.plan}</span></span>
        <StatusChip tone={POLICY_TONE[p.status] ?? 'neutral'} size="sm">{t.status[p.status] ?? p.status}</StatusChip>
      </div>
      <span className="pg-small pg-muted pg-num">{p.policyNo}</span>
      <div className="pg-linkcard__row">
        <span className="pg-small">{t.sumInsured}</span>
        <Amount paise={p.sumInsuredPaise} locale={locale} strong />
      </div>
      {p.bonusPaise > 0 ? (
        <div className="pg-linkcard__row"><span className="pg-small">{t.bonus}</span><Amount paise={p.bonusPaise} locale={locale} variant="payable" /></div>
      ) : null}
      {p.daysToRenewal !== null && p.renewalNo ? (
        <StatusChip tone={p.daysToRenewal < 0 ? 'critical' : p.daysToRenewal <= 30 ? 'warning' : 'info'} icon="refresh" size="sm">{t.renewIn(p.daysToRenewal)}</StatusChip>
      ) : (
        <span className="pg-small pg-muted">{t.ends} {formatDate(p.periodEnd, locale)}</span>
      )}
    </Link>
  );
}
