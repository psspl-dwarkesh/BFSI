import Link from 'next/link';
import { formatDate, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { customerRenewals } from '@/server/read/customer';
import { Amount, Card, CardBody, EmptyState, KeyValue, PageHeader, RenewalStatusChip } from '@/ui';

export default async function RenewalsPage() {
  const actor = await requirePortal('customer');
  const [locale, renewals] = await Promise.all([getLocale(), read((db) => customerRenewals(db, actor))]);
  const hi = locale === 'hi';
  return (
    <div className="pg">
      <PageHeader title={hi ? 'आपके रिन्यूअल' : 'Your renewals'} />
      {renewals.length ? (
        <ul className="pg-grid" role="list">
          {renewals.map((renewal) => (
            <li key={renewal.renewalNo}>
              <Card>
                <CardBody className="pg-stack">
                  <h2 className="pg-section-title"><Link href={`/c/policies/${renewal.policyNo}`}>{renewal.plan}</Link></h2>
                  <div className="pg-cluster pg-cluster--between">
                    <span className="pg-muted">{renewal.renewalNo}</span>
                    <RenewalStatusChip status={renewal.status} locale={locale} size="sm" />
                  </div>
                  <KeyValue items={[
                    { label: hi ? 'रिन्यूअल की तारीख' : 'Renewal due', value: formatDate(renewal.dueDate, locale) },
                    ...(renewal.premiumPaise !== null ? [{ label: hi ? 'मौजूदा प्रीमियम' : 'Quoted premium', value: <Amount paise={renewal.premiumPaise} locale={locale} /> }] : []),
                    ...(renewal.lastYearPaise !== null ? [{ label: hi ? 'पिछला प्रीमियम' : 'Previous premium', value: <Amount paise={renewal.lastYearPaise} locale={locale} /> }] : []),
                  ]} />
                </CardBody>
              </Card>
            </li>
          ))}
        </ul>
      ) : <EmptyState title={hi ? 'कोई रिन्यूअल बाकी नहीं है' : 'No renewals due'} icon="refresh" />}
    </div>
  );
}
