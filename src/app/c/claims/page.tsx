import Link from 'next/link';
import { formatDate, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { customerClaims } from '@/server/read/customer';
import { ButtonLink, Card, CardBody, ClaimStatusChip, EmptyState, PageHeader } from '@/ui';

export default async function ClaimsPage() {
  const actor = await requirePortal('customer');
  const [locale, claims] = await Promise.all([getLocale(), read((db, at) => customerClaims(db, actor, at.toISOString()))]);
  const hi = locale === 'hi';
  return (
    <div className="pg">
      <PageHeader title={hi ? 'आपके क्लेम' : 'Your claims'} actions={<ButtonLink href="/c/claims/new" variant="primary" icon="plus">{hi ? 'क्लेम शुरू करें' : 'Start a claim'}</ButtonLink>} />
      <Card>
        <CardBody>
          {claims.length ? (
            <ul className="pg-list pg-list--divided" role="list">
              {claims.map((claim) => (
                <li className="pg-cluster pg-cluster--between" key={claim.claimNo}>
                  <div className="pg-stack pg-stack--tight">
                    <Link className="pg-linkcard__title" href={`/c/claims/${claim.claimNo}`}>{claim.claimNo} · {claim.line === 'health' ? (hi ? 'स्वास्थ्य' : 'Health') : (hi ? 'मोटर' : 'Motor')}</Link>
                    {claim.statusChangedAt ? <span className="pg-muted">{hi ? 'अपडेट' : 'Updated'} {formatDate(claim.statusChangedAt, locale)}</span> : null}
                  </div>
                  <ClaimStatusChip status={claim.status} locale={locale} size="sm" />
                </li>
              ))}
            </ul>
          ) : <EmptyState title={hi ? 'कोई क्लेम नहीं मिला' : 'No submitted claims'} icon="file-text" />}
        </CardBody>
      </Card>
    </div>
  );
}
