import { notFound } from 'next/navigation';
import { formatDateTime, getLocale } from '@/i18n';
import { read } from '@/server/command';
import type { RuleResult } from '@/server/engines/types';
import { requirePortal } from '@/server/portal';
import { customerCoverage } from '@/server/read/customer';
import { Amount, ButtonLink, Card, CardBody, CardHeader, EmptyState, Icon, PageHeader, StatTile, StatusChip } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';

type CoverageRow = Partial<Pick<RuleResult, 'ruleId' | 'name' | 'result' | 'clause' | 'plain'>> & {
  rule?: string;
  status?: RuleResult['result'];
};

export const generateMetadata = async ({ params }: { params: Promise<{ claimNo: string }> }) =>
  localTitle('Coverage checks', 'कवर की जाँच', (await params).claimNo);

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
  const count = (r: string) => rows.filter((x) => (x.result ?? x.status ?? 'refer') === r).length;
  return (
    <div className="pg">
      <PageHeader title={title} breadcrumbs={[{ label: claimNo, href: `/c/claims/${claimNo}` }, { label: title }]}
        meta={formatDateTime(sheet.createdAt, locale)} subtitle={hi ? 'आपकी पॉलिसी की शर्तों से क्लेम का मिलान।' : 'Your claim checked against your policy rules.'} />
      {rows.length ? (
        <section className="cp-kpis" aria-label={hi ? 'सारांश' : 'Summary'}>
          <StatTile icon="check-circle" tone="good" label={labels.pass.label} value={count('pass')} />
          <StatTile icon="alert" tone={count('fail') ? 'warning' : undefined} label={labels.fail.label} value={count('fail')} />
          <StatTile icon="eye" tone={count('refer') ? 'info' : undefined} label={labels.refer.label} value={count('refer')} />
          {typeof estimate === 'number' ? <StatTile icon="rupee" label={hi ? 'अनुमानित खर्च' : 'Estimated out-of-pocket'} value={<Amount paise={estimate} locale={locale} size="lg" />} /> : null}
        </section>
      ) : null}
      <div className="cp-cols">
        <Card>
          <CardHeader title={hi ? 'पॉलिसी की शर्तें' : 'Policy rules checked'} icon="shield-check" />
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
        <aside className="cp-side">
          <Card tone="muted">
            <CardHeader title={hi ? 'इसे कैसे पढ़ें' : 'How to read this'} icon="info" level={3} />
            <CardBody>
              <ul className="cp-points" role="list">
                <li><Icon name="check-circle" size={18} className="cp-points__icon" /><span className="cp-points__body"><span className="cp-points__title">{labels.pass.label}</span><span className="pg-small pg-muted">{hi ? 'यह शर्त आपके क्लेम में पूरी होती है।' : 'Your claim satisfies this rule.'}</span></span></li>
                <li><Icon name="alert" size={18} className="cp-points__icon" /><span className="cp-points__body"><span className="cp-points__title">{labels.fail.label}</span><span className="pg-small pg-muted">{hi ? 'इस शर्त से राशि पर असर पड़ सकता है। धारा देखें।' : 'This rule may affect the amount. Read the clause.'}</span></span></li>
                <li><Icon name="eye" size={18} className="cp-points__icon" /><span className="cp-points__body"><span className="cp-points__title">{labels.refer.label}</span><span className="pg-small pg-muted">{hi ? 'हमारी टीम इसे हाथ से देखेगी।' : 'Our team will look at this by hand.'}</span></span></li>
              </ul>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="pg-actions">
              <ButtonLink href={`/c/claims/${claimNo}`} size="sm" variant="secondary">{hi ? 'क्लेम पर लौटें' : 'Back to claim'}</ButtonLink>
              <ButtonLink href="/c/grievances" size="sm" variant="ghost" icon="gavel">{hi ? 'असहमत हैं?' : 'Disagree?'}</ButtonLink>
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
