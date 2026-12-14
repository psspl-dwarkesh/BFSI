import Link from 'next/link';
import { formatDate, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { customerClaims, type ClaimCard } from '@/server/read/customer';
import { Amount, ButtonLink, Card, CardBody, CardHeader, ClaimStatusChip, EmptyState, Icon, PageHeader } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';

const DONE = new Set(['paid', 'closed', 'closed_awaiting_documents', 'rejected', 'withdrawn']);

export const generateMetadata = () => localTitle('Your claims', 'आपके क्लेम');

export default async function ClaimsPage() {
  const actor = await requirePortal('customer');
  const [locale, claims] = await Promise.all([getLocale(), read((db, at) => customerClaims(db, actor, at.toISOString()))]);
  const hi = locale === 'hi';
  const open = claims.filter((c) => !DONE.has(c.status));
  const done = claims.filter((c) => DONE.has(c.status));
  const lineName = (line: ClaimCard['line']) => (line === 'health' ? (hi ? 'स्वास्थ्य' : 'Health') : (hi ? 'मोटर' : 'Motor'));
  // Money the bank has confirmed, against what was claimed: "Paid ₹12,400 of ₹12,400".
  const paidText = (paid: number, claimed: number | null) => {
    const p = <Amount paise={paid} locale={locale} />;
    if (!claimed) return hi ? <>{p} का भुगतान हुआ</> : <>Paid {p}</>;
    const c = <Amount paise={claimed} locale={locale} />;
    return hi ? <>{c} में से {p} का भुगतान हुआ</> : <>Paid {p} of {c}</>;
  };
  const row = (claim: ClaimCard) => (
    <li className="pg-cluster pg-cluster--between" key={claim.claimNo}>
      <div className="pg-stack pg-stack--tight">
        <Link className="pg-linkcard__title" href={`/c/claims/${claim.claimNo}`}>{claim.claimNo} · {lineName(claim.line)}</Link>
        <span className="pg-small pg-muted">
          {claim.statusChangedAt ? `${hi ? 'अपडेट' : 'Updated'} ${formatDate(claim.statusChangedAt, locale)}` : null}
          {claim.paidPaise ? <>{claim.statusChangedAt ? ' · ' : ''}{paidText(claim.paidPaise, claim.claimedPaise)}</>
            : claim.claimedPaise ? <>{claim.statusChangedAt ? ' · ' : ''}{hi ? 'क्लेम राशि' : 'Claimed'} <Amount paise={claim.claimedPaise} locale={locale} /></> : null}
        </span>
      </div>
      <ClaimStatusChip status={claim.status} locale={locale} size="sm" />
    </li>
  );
  const steps: Array<[string, string, string]> = hi
    ? [['plus', 'क्लेम दर्ज करें', 'कुछ ही मिनटों में घटना की जानकारी दें।'], ['upload', 'दस्तावेज़ भेजें', 'हम एक ही बार में पूरी सूची बताते हैं।'], ['check-circle', 'निर्णय पाएँ', 'हर चरण पर आपको अपडेट मिलता है।']]
    : [['plus', 'File the claim', 'Tell us what happened in a few minutes.'], ['upload', 'Send documents', 'We list everything we need in one go.'], ['check-circle', 'Get a decision', 'You get an update at every stage.']];
  return (
    <div className="pg">
      <PageHeader
        title={hi ? 'आपके क्लेम' : 'Your claims'}
        subtitle={hi ? 'चल रहे और निपटे हुए सभी क्लेम एक जगह।' : 'Everything in progress and everything settled, in one place.'}
        actions={<ButtonLink href="/c/claims/new" variant="primary" icon="plus">{hi ? 'क्लेम शुरू करें' : 'Start a claim'}</ButtonLink>}
      />
      <div className="cp-cols cp-cols--stack">
        <div className="pg-stack pg-stack--loose">
          <Card>
            <CardHeader title={hi ? 'चल रहे क्लेम' : 'In progress'} icon="activity" />
            <CardBody>
              {open.length ? <ul className="pg-list pg-list--divided" role="list">{open.map(row)}</ul>
                : <EmptyState compact title={hi ? 'कोई क्लेम नहीं चल रहा' : 'No claims in progress'} body={hi ? 'कुछ होने पर आप यहीं से क्लेम शुरू कर सकते हैं।' : 'If something happens, you can start a claim from here.'} icon="check-circle" headingLevel={3} action={<ButtonLink href="/c/claims/new" size="sm">{hi ? 'क्लेम शुरू करें' : 'Start a claim'}</ButtonLink>} />}
            </CardBody>
          </Card>
          {done.length ? (
            <Card>
              <CardHeader title={hi ? 'निपटे हुए क्लेम' : 'Settled and closed'} icon="history" />
              <CardBody><ul className="pg-list pg-list--divided" role="list">{done.map(row)}</ul></CardBody>
            </Card>
          ) : null}
        </div>

        <aside className="cp-side">
          <Card tone="muted">
            <CardHeader title={hi ? 'क्लेम कैसे चलता है' : 'How a claim works'} level={3} icon="info" />
            <CardBody>
              <ul className="cp-points" role="list">
                {steps.map(([icon, title, body]) => (
                  <li key={title}>
                    <Icon name={icon as 'plus'} size={18} className="cp-points__icon" />
                    <span className="cp-points__body"><span className="cp-points__title">{title}</span><span className="pg-small pg-muted">{body}</span></span>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={hi ? 'जल्दी पहुँचें' : 'Quick links'} level={3} icon="zap" />
            <CardBody>
              <ul className="cp-quick" role="list">
                <li><Link href="/c/network" className="cp-quick__item"><span className="cp-quick__icon"><Icon name="map-pin" size={18} /></span><span className="cp-quick__text"><span className="cp-quick__label">{hi ? 'अस्पताल या गैराज खोजें' : 'Find a hospital or garage'}</span></span></Link></li>
                <li><Link href="/c/help" className="cp-quick__item"><span className="cp-quick__icon"><Icon name="help" size={18} /></span><span className="cp-quick__text"><span className="cp-quick__label">{hi ? 'क्लेम गाइड' : 'Claim guides'}</span></span></Link></li>
              </ul>
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
