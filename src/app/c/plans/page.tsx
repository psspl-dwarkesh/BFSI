// Plans: the customer's current plans and benefits in plain words, their applications, and the plans we sell.
import Link from 'next/link';
import { formatDate, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { customerPlansOverview } from '@/server/read/plans';
import { Amount, Badge, ButtonLink, Card, CardBody, CardHeader, EmptyState, PageHeader, StatusChip } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';
import { BenefitSummary } from './_components/Benefits';
import { PROPOSAL_STATUS, statusLabel, t } from './copy';
import './plans.css';

export const generateMetadata = () => localTitle('Plans', 'प्लान');
export const dynamic = 'force-dynamic';

export default async function PlansPage() {
  const [actor, locale] = await Promise.all([requirePortal('customer'), getLocale()]);
  const v = await read((db, at) => customerPlansOverview(db, actor, at));
  const hi = locale === 'hi';
  const names = new Map(v.catalogue.map((c) => [c.code, c.name]));
  const open = v.proposals.filter((p) => !['issued', 'cancelled', 'declined'].includes(p.status));
  const closed = v.proposals.filter((p) => ['issued', 'cancelled', 'declined'].includes(p.status));

  return (
    <div className="pg">
      <PageHeader
        title={hi ? 'प्लान' : 'Plans'}
        subtitle={hi ? 'आपके प्लान और उनके लाभ आसान शब्दों में, और हमारे दूसरे प्लान।' : 'Your plans and what they cover, in plain words, and the other plans we offer.'}
        actions={<ButtonLink href="/c/plans/compare" icon="scale">{hi ? 'प्लान की तुलना करें' : 'Compare plans'}</ButtonLink>}
      />

      {open.length ? (
        <Card>
          <CardHeader title={hi ? 'आपके आवेदन' : 'Your applications'} icon="file-text" />
          <CardBody>
            <ul className="pg-list pg-list--divided" role="list">
              {open.map((p) => (
                <li key={p.proposalNo} className="pg-cluster pg-cluster--between">
                  <span className="pg-stack pg-stack--tight">
                    <Link href={`/c/plans/apply/${p.proposalNo}`} className="pg-linkcard__title">{t(names.get(p.planCode) ?? { en: p.planName, hi: p.planName }, hi)}</Link>
                    <span className="pg-small pg-muted">
                      <span className="pg-num">{p.proposalNo}</span> · {hi ? 'शुरू' : 'Started'} {formatDate(p.createdAt, locale)}
                      {p.totalPaise !== null ? <> · <Amount paise={p.totalPaise} locale={locale} /></> : null}
                    </span>
                  </span>
                  <StatusChip tone={PROPOSAL_STATUS[p.status]?.tone ?? 'neutral'} size="sm">{statusLabel(p.status, hi)}</StatusChip>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      ) : null}

      <section className="pg-stack" aria-labelledby="pl-mine">
        <h2 id="pl-mine" className="pg-section-title">{hi ? 'आपके प्लान' : 'Your plans'}</h2>
        {v.policies.length ? (
          <div className="pg-stack pg-stack--loose">
            {v.policies.map((b) => (
              <Card key={b.policyNo}>
                <CardHeader
                  title={b.plan ? t(b.plan.name, hi) : b.planName}
                  subtitle={<><span className="pg-num">{b.policyNo}</span>{b.plan ? ` · ${t(b.plan.summary, hi)}` : ''}</>}
                  icon={b.line === 'health' ? 'heart-pulse' : 'car'}
                  actions={<ButtonLink href={`/c/plans/benefits/${b.policyNo}`} size="sm" iconEnd="arrow-right">{hi ? 'सभी लाभ देखें' : 'See all benefits'}</ButtonLink>}
                />
                <CardBody className="pg-stack">
                  <BenefitSummary b={b} locale={locale} />
                  {b.status === 'grace' || b.renewalNo ? (
                    <div className="pg-cluster">
                      {b.status === 'grace' ? <StatusChip tone="warning" size="sm">{hi ? 'ग्रेस अवधि में' : 'In grace period'}</StatusChip> : null}
                      {b.renewalNo ? <ButtonLink href={`/c/renew/${b.renewalNo}`} size="sm" variant="secondary" icon="refresh">{hi ? 'रिन्यूअल देखें' : 'See your renewal'}</ButtonLink> : null}
                    </div>
                  ) : null}
                </CardBody>
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState
            icon="umbrella"
            title={hi ? 'अभी आपके पास कोई सक्रिय प्लान नहीं है' : 'You have no active plan right now'}
            body={hi ? 'नीचे कोई प्लान चुनें, कीमत देखें और कुछ ही मिनटों में खरीदें।' : 'Pick a plan below, see the price and buy it in a few minutes.'}
          />
        )}
      </section>

      <section className="pg-stack" aria-labelledby="pl-buy">
        <div className="pg-cluster pg-cluster--between">
          <h2 id="pl-buy" className="pg-section-title">{hi ? 'प्लान जो आप खरीद सकते हैं' : 'Plans you can buy'}</h2>
          <ButtonLink href="/c/plans/compare" size="sm" variant="link" iconEnd="arrow-right">{hi ? 'साथ-साथ तुलना करें' : 'Compare side by side'}</ButtonLink>
        </div>
        <ul className="pl-cards" role="list">
          {v.catalogue.map((c) => (
            <li key={c.code}>
              <article className={c.own ? 'pl-card pl-card--own' : 'pl-card'} aria-labelledby={`pl-${c.code}`}>
                <div className="pl-card__top">
                  <h3 id={`pl-${c.code}`} className="pl-card__name">{t(c.name, hi)}</h3>
                  {c.own ? <Badge tone="accent" icon="check-circle">{hi ? 'आपका प्लान' : 'Your plan'}</Badge> : <Badge tone="outline">{c.line === 'health' ? (hi ? 'स्वास्थ्य' : 'Health') : (hi ? 'मोटर' : 'Motor')}</Badge>}
                </div>
                <p className="pg-small">{t(c.summary, hi)}</p>
                <div className="pl-card__price">
                  <span className="pg-small pg-muted">{hi ? 'सालाना कीमत, शुरुआत' : 'Yearly price from'}</span>
                  <Amount paise={c.fromPaise} locale={locale} size="lg" strong />
                  <span className="pg-small pg-muted">{hi ? 'उदाहरण: ' : 'Example: '}{t(c.assumption, hi)}</span>
                </div>
                <div className="pl-card__foot">
                  <ButtonLink href={`/c/plans/buy/${c.code}`} size="sm" variant="primary" iconEnd="arrow-right">{hi ? 'अपनी कीमत देखें' : 'Get your price'}</ButtonLink>
                </div>
              </article>
            </li>
          ))}
        </ul>
        <p className="pg-small pg-muted">{hi ? 'आपकी असली कीमत उम्र, कवर और आपके चुने विकल्पों पर निर्भर करती है।' : 'Your actual price depends on age, cover and the options you choose.'}</p>
      </section>

      {closed.length ? (
        <Card tone="muted">
          <CardHeader title={hi ? 'पिछले आवेदन' : 'Earlier applications'} icon="list" level={3} />
          <CardBody>
            <ul className="pg-list pg-list--divided" role="list">
              {closed.map((p) => (
                <li key={p.proposalNo} className="pg-cluster pg-cluster--between">
                  <span className="pg-stack pg-stack--tight">
                    <Link href={p.status === 'issued' ? `/c/plans/apply/${p.proposalNo}/done` : `/c/plans/apply/${p.proposalNo}`} className="pg-linkcard__title">{t(names.get(p.planCode) ?? { en: p.planName, hi: p.planName }, hi)}</Link>
                    <span className="pg-small pg-muted"><span className="pg-num">{p.proposalNo}</span>{p.policyNo ? <> · <span className="pg-num">{p.policyNo}</span></> : null}</span>
                  </span>
                  <StatusChip tone={PROPOSAL_STATUS[p.status]?.tone ?? 'neutral'} size="sm">{statusLabel(p.status, hi)}</StatusChip>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}
