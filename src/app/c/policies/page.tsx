import Link from 'next/link';
import { formatDate, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { customerPolicies } from '@/server/read/customer';
import { customerOverview, customerPolicyExtras } from '@/server/read/customer-overview';
import { Amount, ButtonLink, Card, CardBody, CardHeader, EmptyState, Icon, Meter, PageHeader, StatTile, StatusChip, type StatusTone } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';

const TONE: Record<string, StatusTone> = { active: 'good', grace: 'warning', lapsed: 'critical', renewed: 'info', expired: 'neutral', cancelled: 'neutral', ported_out: 'neutral' };

export const generateMetadata = () => localTitle('Your policies', 'आपकी पॉलिसियाँ');

export default async function PoliciesPage() {
  const actor = await requirePortal('customer');
  const [locale, { policies, extras, overview }] = await Promise.all([
    getLocale(),
    read(async (db, at) => {
      const [policies, extras, overview] = await Promise.all([customerPolicies(db, actor), customerPolicyExtras(db, actor), customerOverview(db, actor, at)]);
      return { policies, extras, overview };
    }),
  ]);
  const hi = locale === 'hi';
  const status: Record<string, string> = hi
    ? { active: 'सक्रिय', grace: 'ग्रेस अवधि में', lapsed: 'लैप्स', renewed: 'रिन्यू हुई', expired: 'समाप्त', cancelled: 'रद्द', ported_out: 'दूसरे बीमाकर्ता को गई' }
    : { active: 'Active', grace: 'In grace period', lapsed: 'Lapsed', renewed: 'Renewed', expired: 'Expired', cancelled: 'Cancelled', ported_out: 'Moved to another insurer' };
  const usage = new Map(overview.usage.map((u) => [u.policyNo, u]));
  const members = policies.reduce((n, p) => n + (extras[p.policyNo]?.memberCount ?? 0), 0);
  const healthCount = policies.filter((p) => p.line === 'health').length;
  const motorCount = policies.length - healthCount;
  return (
    <div className="pg">
      <PageHeader
        title={hi ? 'आपकी पॉलिसियाँ' : 'Your policies'}
        subtitle={hi ? 'हर पॉलिसी का कवर, प्रीमियम और अवधि एक जगह।' : 'Cover, premium and dates for every policy, in one place.'}
        actions={<ButtonLink href="/c/renew" variant="secondary" icon="refresh">{hi ? 'रिन्यूअल देखें' : 'View renewals'}</ButtonLink>}
      />
      {policies.length ? (
        <>
          <section className="cp-kpis" aria-label={hi ? 'सारांश' : 'Summary'}>
            <StatTile icon="umbrella" label={hi ? 'सक्रिय पॉलिसियाँ' : 'Active policies'} value={overview.totals.activePolicies} hint={hi ? `कुल ${overview.totals.totalPolicies}` : `${overview.totals.totalPolicies} in total`} />
            <StatTile icon="shield-check" label={hi ? 'कुल कवर' : 'Total cover'} value={<Amount paise={overview.totals.activeSumInsuredPaise} locale={locale} size="lg" />} hint={hi ? 'सक्रिय पॉलिसियाँ' : 'Active policies'} />
            <StatTile icon="rupee" label={hi ? 'वार्षिक प्रीमियम' : 'Yearly premium'} value={<Amount paise={overview.totals.activePremiumPaise} locale={locale} size="lg" />} hint={hi ? 'सक्रिय पॉलिसियाँ' : 'Active policies'} />
            <StatTile icon="users" label={hi ? 'कवर किए गए सदस्य' : 'People covered'} value={members} hint={hi ? `${healthCount} स्वास्थ्य, ${motorCount} मोटर` : `${healthCount} health, ${motorCount} motor`} />
          </section>

          <ul className="cp-grid cp-grid--lg" role="list">
            {policies.map((policy) => {
              const x = extras[policy.policyNo];
              const u = usage.get(policy.policyNo);
              const pct = u && u.sumInsuredPaise > 0 ? Math.min(100, Math.round((u.paidPaise / u.sumInsuredPaise) * 100)) : 0;
              return (
                <li key={policy.id}>
                  <Card>
                    <CardHeader
                      level={2}
                      icon={policy.line === 'health' ? 'heart-pulse' : 'car'}
                      title={<Link href={`/c/policies/${policy.policyNo}`}>{policy.plan}</Link>}
                      subtitle={<span className="pg-num">{policy.policyNo}</span>}
                      actions={<StatusChip tone={TONE[policy.status] ?? 'neutral'} size="sm">{status[policy.status] ?? policy.status}</StatusChip>}
                    />
                    <CardBody className="pg-stack">
                      <dl className="cp-facts">
                        <div><dt>{hi ? 'बीमा राशि' : 'Sum insured'}</dt><dd><Amount paise={policy.sumInsuredPaise} locale={locale} strong /></dd></div>
                        {x ? <div><dt>{hi ? 'वार्षिक प्रीमियम' : 'Yearly premium'}</dt><dd><Amount paise={x.premiumPaise} locale={locale} /></dd></div> : null}
                        {policy.bonusPaise > 0 ? <div><dt>{hi ? 'अर्जित बोनस' : 'Bonus earned'}</dt><dd><Amount paise={policy.bonusPaise} locale={locale} variant="payable" /></dd></div> : null}
                        {x && policy.line === 'health' ? <div><dt>{hi ? 'कवर किए गए सदस्य' : 'People covered'}</dt><dd>{x.memberCount}</dd></div> : null}
                        {x ? <div><dt>{hi ? 'कवर की अवधि' : 'Cover period'}</dt><dd>{formatDate(x.periodStart, locale)} – {formatDate(policy.periodEnd, locale)}</dd></div> : <div><dt>{hi ? 'कवर समाप्त' : 'Cover ends'}</dt><dd>{formatDate(policy.periodEnd, locale)}</dd></div>}
                      </dl>
                      {u ? <Meter value={pct} label={hi ? 'कवर के मुकाबले भुगतान' : 'Paid out against cover'} tone="good" bands={[{ upTo: 100, label: '%' }]} locale={locale}
                        hint={hi ? `इस पॉलिसी पर ${u.claimCount} क्लेम` : `${u.claimCount} claim${u.claimCount === 1 ? '' : 's'} on this policy`} /> : null}
                      {x && x.addOns.length ? (
                        <div className="pg-cluster">
                          <span className="pg-small pg-muted">{hi ? 'ऐड-ऑन' : 'Add-ons'}</span>
                          {x.addOns.map((a) => <StatusChip key={a} tone="neutral" size="sm" icon={false}>{a.replace(/_/g, ' ')}</StatusChip>)}
                        </div>
                      ) : null}
                      <div className="pg-actions">
                        <ButtonLink href={`/c/policies/${policy.policyNo}`} size="sm" variant="secondary">{hi ? 'पॉलिसी देखें' : 'View policy'}</ButtonLink>
                        {policy.status === 'active' ? <ButtonLink href="/c/claims/new" size="sm" variant="ghost" icon="plus">{hi ? 'क्लेम शुरू करें' : 'Start a claim'}</ButtonLink> : null}
                      </div>
                    </CardBody>
                  </Card>
                </li>
              );
            })}
          </ul>

          <Card tone="muted">
            <CardBody>
              <ul className="cp-points cp-points--trio" role="list">
                <li><Icon name="clock" size={20} className="cp-points__icon" /><span className="cp-points__body"><strong className="cp-points__title">{hi ? 'रिन्यूअल समय पर' : 'Renew on time'}</strong><span className="pg-small pg-muted">{hi ? 'समय पर रिन्यू करने से बोनस और प्रतीक्षा अवधि बनी रहती है।' : 'Renewing on time keeps your bonus and waiting periods running.'}</span></span></li>
                <li><Icon name="heart-pulse" size={20} className="cp-points__icon" /><span className="cp-points__body"><strong className="cp-points__title">{hi ? 'स्वास्थ्य जानकारी अपडेट रखें' : 'Keep health details current'}</strong><span className="pg-small pg-muted">{hi ? 'नई स्थिति बताएँ ताकि क्लेम के समय रुकावट न हो।' : 'Tell us about new conditions so a claim is never held up.'}</span></span></li>
                <li><Icon name="map-pin" size={20} className="cp-points__icon" /><span className="cp-points__body"><strong className="cp-points__title">{hi ? 'नेटवर्क में इलाज' : 'Use the network'}</strong><span className="pg-small pg-muted">{hi ? 'नेटवर्क अस्पताल और गैराज में कैशलेस सुविधा मिलती है।' : 'Network hospitals and garages offer cashless service.'}</span></span></li>
              </ul>
            </CardBody>
          </Card>
        </>
      ) : <EmptyState title={hi ? 'कोई पॉलिसी नहीं मिली' : 'No policies found'} icon="umbrella" />}
    </div>
  );
}
