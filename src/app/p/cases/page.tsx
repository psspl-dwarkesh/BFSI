import { now as clockNow } from '@/server/clock';
// P10 Investigation casefiles (investigator): the field partner's investigations: brief, task checklist, findings
// and deadline. The agency adds findings and ticks tasks; the outcome is shown only once the insurer closes the case.
import type { Metadata } from 'next';
import { formatDate, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { investigatorCases, type InvestigationCase } from '@/server/read/partner';
import { investigatorStats } from '@/server/read/partner-overview';
import { Alert, Card, CardBody, CardHeader, EmptyState, Icon, PageHeader, StatTile, StatusChip, type StatusTone } from '@/ui';
import { InvestigatorInsights } from '../_components/blocks';
import { copyFor } from '../_components/copy';
import { CaseActions } from './CaseActions';

export const metadata: Metadata = { title: 'Investigation casefiles' };
export const dynamic = 'force-dynamic';

const OUTCOME_TONE: Record<string, StatusTone> = { genuine: 'good', suspected: 'warning', proven: 'critical' };
const OUTCOME_LABEL: Record<string, string> = { genuine: 'Genuine', suspected: 'Suspected', proven: 'Proven' };

export default async function CasesPage() {
  const [actor, locale] = await Promise.all([requirePageRole('partner', 'investigator'), getLocale()]);
  const { cases, stats } = await read(async (db, at) => {
    const [cases, stats] = await Promise.all([investigatorCases(db, actor), investigatorStats(db, actor, at)]);
    return { cases, stats };
  });
  const now = (await clockNow()).getTime();
  const t = copyFor(locale);
  const open = cases.filter((c) => !c.closedAt).length;

  return (
    <div className="pg">
      <PageHeader title="Investigation casefiles" subtitle={actor.partnerName ?? undefined} />

      <div className="pp-kpis">
        <StatTile label="Open cases" value={String(open)} icon="search" tone={open ? 'warning' : 'neutral'} />
        <StatTile label="Total casefiles" value={String(cases.length)} icon="clipboard" />
        <StatTile label={t.iOverdue} value={String(stats.overdue)} icon="alert-circle" tone={stats.overdue ? 'critical' : 'neutral'} />
        <StatTile label={t.iAvgClose} value={stats.avgCloseDays != null ? String(stats.avgCloseDays) : '-'} icon="clock" hint={`${t.iClosed}: ${stats.closed}`} />
      </div>

      <div className="pp-layout pg-flow">
        <div className="pp-main">
      {cases.length ? cases.map((c: InvestigationCase) => {
        const overdue = !c.closedAt && Date.parse(c.deadlineAt) < now;
        const doneTasks = c.tasks.filter((t) => t.done).length;
        return (
          <Card key={c.caseNo}>
            <CardHeader
              title={<span className="pg-num">{c.caseNo}</span>}
              subtitle={c.claimNo ? `Claim ${c.claimNo}` : undefined}
              level={3}
              actions={c.outcome
                ? <StatusChip tone={OUTCOME_TONE[c.outcome] ?? 'neutral'} size="sm">{OUTCOME_LABEL[c.outcome] ?? c.outcome}</StatusChip>
                : c.closedAt
                  ? <StatusChip tone="neutral" size="sm">Closed {formatDate(c.closedAt, locale)}</StatusChip>
                  : <StatusChip tone={overdue ? 'critical' : 'info'} size="sm" icon="clock">{overdue ? 'Deadline passed' : `Due ${formatDate(c.deadlineAt, locale)}`}</StatusChip>}
            />
            <CardBody className="pg-stack">
              <p>{c.brief}</p>
              <div className="pg-cluster pg-small pg-muted">
                <span>Opened {formatDate(c.openedAt, locale)}</span>
                <span>Deadline {formatDate(c.deadlineAt, locale)}</span>
                {c.extensionCount > 0 ? <span>{c.extensionCount} extension{c.extensionCount === 1 ? '' : 's'}</span> : null}
                {c.fraudCategory ? <span>Category: {c.fraudCategory}</span> : null}
              </div>

              {c.tasks.length ? (
                <div className="pg-stack pg-stack--tight">
                  <p className="pg-small pg-muted">Tasks ({doneTasks}/{c.tasks.length})</p>
                  <ul className="pg-list" role="list">
                    {c.tasks.map((t, i) => (
                      <li key={t.id ?? i} className="pg-cluster"><Icon name={t.done ? 'check-circle' : 'clock'} size={16} label={t.done ? 'Done' : 'Pending'} /><span className={t.done ? 'pg-muted' : undefined}>{t.text}</span></li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {c.findings.length ? (
                <div className="pg-stack pg-stack--tight">
                  <p className="pg-small pg-muted">Findings</p>
                  <ul className="pg-list pg-list--divided" role="list">{c.findings.map((f, i) => <li key={i}>{f}</li>)}</ul>
                </div>
              ) : null}

              {c.outcomeNote ? <Alert tone={c.outcome === 'genuine' ? 'success' : 'warning'} title="Outcome" compact>{c.outcomeNote}</Alert> : null}

              {!c.closedAt ? <CaseActions caseNo={c.caseNo} openTasks={c.tasks.flatMap((t) => (t.id && !t.done ? [{ id: t.id, text: t.text }] : []))} /> : null}
            </CardBody>
          </Card>
        );
      }) : (
        <Card><CardBody><EmptyState title="No casefiles assigned" body="Field investigations allocated to you will appear here." icon="search" compact /></CardBody></Card>
      )}
        </div>
        <aside className="pp-side">
          <InvestigatorInsights stats={stats} locale={locale} />
        </aside>
      </div>
    </div>
  );
}
