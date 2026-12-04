import { randomUUID } from 'node:crypto';
import { getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { customerPolicies } from '@/server/read/customer';
import { Card, CardBody, EmptyState, PageHeader } from '@/ui';
import { ClaimForm } from './ClaimForm';

export default async function NewClaimPage() {
  const actor = await requirePortal('customer');
  const [locale, policies] = await Promise.all([getLocale(), read((db) => customerPolicies(db, actor))]);
  const hi = locale === 'hi';
  const title = hi ? 'नया क्लेम दर्ज करें' : 'Start a claim';
  return (
    <div className="pg">
      <PageHeader title={title} breadcrumbs={[{ label: hi ? 'क्लेम' : 'Claims', href: '/c/claims' }, { label: title }]} />
      <Card><CardBody>
        {policies.length ? <ClaimForm policies={policies.map(({ id, plan, policyNo, line }) => ({ id, plan, policyNo, line }))} requestKey={randomUUID()} locale={locale} />
          : <EmptyState title={hi ? 'आपके खाते पर कोई पॉलिसी नहीं मिली' : 'No policies found on your account'} />}
      </CardBody></Card>
    </div>
  );
}
