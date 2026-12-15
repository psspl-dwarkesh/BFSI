import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate } from '@/i18n';
import { CLAIM_STATUS_LABELS } from '@/server/core/types';
import { clockOffsetMs } from '@/server/clock';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { homeClaims } from '@/server/read/portal-home';
import { opsMyTasks, opsRecentActivity, type OpsTask } from '@/server/read/ops-overview';
import { refLabel } from '@/server/read/decision-refs';
import { ButtonLink, Card, CardBody, CardHeader, EmptyState, PageHeader, Timeline } from '@/ui';
import { HomeClaimQueue } from '../_shell/HomeClaimQueue';
import { roleLabel } from '../_shell/PortalFrame';
import { MixRows } from './parts';

export const metadata: Metadata = { title: 'My queue' };

/** Where a task is worked: the desk that acts on it, or the record itself. Null when the task has no page in this portal. */
function taskHref(t: OpsTask): string | null {
  const ref = t.recordRef ? encodeURIComponent(t.recordRef) : null;
  switch (t.type) {
    case 'release_payment': case 'payment_failed': return '/ops/payments';
    case 'approve_above_limit': case 'manager_review': case 'committee_review': case 'appeal_review': case 'preauth_denial_review': return '/ops/approvals';
    case 'preauth_review': return '/ops/medical';
    case 'dispute_review': return ref ? `/ops/claims/${ref}#disputes` : null;
    case 'underwriting_referral': return '/ops/underwriting';
    case 'retention_contact': case 'retention_overdue': return '/ops/retention';
    case 'case_outcome_approval': case 'investigation_overdue': return '/ops/fraud#investigations';
    case 'fraud_alert': return '/ops/fraud';
    case 'service_request': return '/ops/requests';
    case 'grievance': case 'grievance_escalation': return '/ops/grievances';
    default: break;
  }
  if (t.recordType === 'claim' && ref) return `/ops/claims/${ref}`;
  if (t.recordType === 'proposal' && ref) return `/ops/underwriting/${ref}`;
  if (t.recordType === 'renewal') return '/ops/renewals';
  return null;
}

export default async function OpsHome() {
  const actor = await requirePortal('ops');
  const { claims, offsetMs, tasks, activity } = await read(async (db, at) => {
    const [claims, tasks, activity, offsetMs] = await Promise.all([
      homeClaims(db, actor, at),
      opsMyTasks(db, actor),
      opsRecentActivity(db, actor, at),
      clockOffsetMs(),
    ]);
    return { claims, tasks, activity, offsetMs };
  });

  return (
    <div className="pg">
      <PageHeader
        title="My queue"
        subtitle={roleLabel(actor)}
        actions={<ButtonLink href="/ops/claims" variant="secondary" icon="file-text">All claims</ButtonLink>}
      />

      <div className="ops-split ops-split--beside">
        <div className="pg-stack pg-stack--loose">
          <HomeClaimQueue claims={claims} offsetMs={offsetMs} audience="staff" />
          <Card>
            <CardHeader title="Recent activity" icon="activity" subtitle="Latest status changes on claims in your scope" />
            <CardBody>
              {activity.length ? (
                <Timeline
                  label="Recent claim activity"
                  items={activity.map((a) => ({
                    id: a.id,
                    at: a.at,
                    title: <><Link href={`/ops/claims/${a.claimNo}`} className="pg-num">{a.claimNo}</Link> moved to {CLAIM_STATUS_LABELS[a.to]?.toLowerCase() ?? a.to}</>,
                    actorLabel: `by ${refLabel(a.actor)}`,
                    detail: a.reason ? a.reason.replace(/\b(?:rule|model):[A-Za-z_]+@[\d.]+/g, (ref) => refLabel(ref)) : undefined,
                    state: 'done' as const,
                  }))}
                />
              ) : <EmptyState title="No recent activity" compact icon="activity" />}
            </CardBody>
          </Card>
        </div>

        <div className="ops-side">
          <Card>
            <CardHeader title="My tasks" icon="clipboard" subtitle={tasks.total > tasks.rows.length ? `Showing ${tasks.rows.length} of ${tasks.total}` : undefined} />
            <CardBody>
              {tasks.rows.length ? (
                <MixRows
                  label="Open tasks"
                  items={tasks.rows.map((t) => ({
                    label: (() => {
                      const meta = [t.recordRef && !t.title.includes(t.recordRef) ? t.recordRef : null, t.pooled ? 'Team pool' : null].filter(Boolean).join(' · ');
                      const href = taskHref(t);
                      return <>{href ? <Link href={href}>{t.title}</Link> : <span>{t.title}</span>}{meta ? <span className="pg-small pg-muted ops-rows__meta">{meta}</span> : null}</>;
                    })(),
                    figure: t.dueAt ? <span className="pg-small">{formatDate(t.dueAt)}</span> : <span className="pg-small pg-muted">No date</span>,
                  }))}
                />
              ) : <EmptyState title="No open tasks" compact icon="check-circle" />}
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
