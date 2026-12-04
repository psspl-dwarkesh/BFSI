import Link from 'next/link';
import { formatDate, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { customerPolicies } from '@/server/read/customer';
import { Amount, Card, CardBody, EmptyState, PageHeader } from '@/ui';

export default async function PoliciesPage() {
  const actor = await requirePortal('customer');
  const [locale, policies] = await Promise.all([getLocale(), read((db) => customerPolicies(db, actor))]);
  const hi = locale === 'hi';
  return (
    <div className="pg">
      <PageHeader title={hi ? 'आपकी पॉलिसियाँ' : 'Your policies'} />
      {policies.length ? (
        <ul className="pg-grid" role="list">
          {policies.map((policy) => (
            <li key={policy.id}>
              <Card>
                <CardBody className="pg-stack pg-stack--tight">
                  <h2 className="pg-section-title"><Link href={`/c/policies/${policy.policyNo}`}>{policy.plan}</Link></h2>
                  <span className="pg-muted">{policy.policyNo}</span>
                  <span><Amount paise={policy.sumInsuredPaise} locale={locale} strong /> · {hi ? 'बीमा राशि' : 'Sum insured'}</span>
                  <span>{hi ? 'कवर समाप्त' : 'Cover ends'} {formatDate(policy.periodEnd, locale)}</span>
                </CardBody>
              </Card>
            </li>
          ))}
        </ul>
      ) : <EmptyState title={hi ? 'कोई पॉलिसी नहीं मिली' : 'No policies found'} icon="umbrella" />}
    </div>
  );
}
