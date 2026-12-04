import { notFound } from 'next/navigation';
import { formatDateTime, getLocale } from '@/i18n';
import { read } from '@/server/command';
import type { RuleResult } from '@/server/engines/types';
import { requirePortal } from '@/server/portal';
import { customerCoverage } from '@/server/read/customer';
import { Amount, Card, CardBody, CardHeader, EmptyState, PageHeader, StatusChip } from '@/ui';

type CoverageRow = Partial<Pick<RuleResult, 'ruleId' | 'name' | 'result' | 'clause' | 'plain'>> & {
  rule?: string;
  status?: RuleResult['result'];
};

export default async function CoveragePage({ params }: { params: Promise<{ claimNo: string }> }) {
  const [{ claimNo }, actor, locale] = await Promise.all([params, requirePortal('customer'), getLocale()]);
  const sheet = await read((db, at) => customerCoverage(db, actor, claimNo, at.toISOString()));
  if (!sheet) notFound();
  const hi = locale === 'hi';
  const title = hi ? 'कवर की जाँच' : 'Coverage checks';
  const rows = Array.isArray(sheet.results) ? sheet.results as CoverageRow[] : [];
  const summary = sheet.summary as { expectedOutOfPocketPaise?: number; estimatedOutOfPocketPaise?: number } | null;
  const estimate = summary?.expectedOutOfPocketPaise ?? summary?.estimatedOutOfPocketPaise;
  const labels = {
    pass: { label: hi ? 'शर्त पूरी' : 'Meets rule', tone: 'good' },
    fail: { label: hi ? 'शर्त अधूरी' : 'Rule unmet', tone: 'warning' },
    refer: { label: hi ? 'समीक्षा ज़रूरी' : 'Review needed', tone: 'info' },
  } as const;
  return (
    <div className="pg">
      <PageHeader title={title} breadcrumbs={[{ label: claimNo, href: `/c/claims/${claimNo}` }, { label: title }]}
        meta={formatDateTime(sheet.createdAt, locale)} />
      {typeof estimate === 'number' ? (
        <Card>
          <CardHeader title={hi ? 'आपके अनुमानित खर्च' : 'Estimated out-of-pocket expense'} />
          <CardBody><Amount paise={estimate} locale={locale} strong /></CardBody>
        </Card>
      ) : null}
      <Card>
        <CardHeader title={hi ? 'पॉलिसी की शर्तें' : 'Policy rules checked'} />
        <CardBody>
          {rows.length ? <ul className="pg-list pg-list--divided" role="list">
            {rows.map((row, index) => {
              const label = labels[row.result ?? row.status ?? 'refer'] ?? labels.refer;
              return (
                <li key={row.ruleId ?? index} className="pg-stack pg-stack--tight">
                  <div className="pg-cluster pg-cluster--between">
                    <strong>{row.name ?? row.rule ?? (hi ? 'पॉलिसी की शर्त' : 'Policy rule')}</strong>
                    <StatusChip tone={label.tone} size="sm">{label.label}</StatusChip>
                  </div>
                  {row.plain?.[locale] ? <p>{row.plain[locale]}</p> : null}
                  {row.clause ? <span className="pg-muted">{hi ? 'धारा' : 'Clause'} {row.clause}</span> : null}
                </li>
              );
            })}
          </ul> : <EmptyState title={hi ? 'जाँच का विवरण नहीं मिला' : 'No rule details available'} compact />}
        </CardBody>
      </Card>
    </div>
  );
}
