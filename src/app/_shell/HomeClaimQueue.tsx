import type { HomeClaim } from '@/server/read/portal-home';
import { Card, CardBody, CardHeader, ClaimStatusChip, EmptyState, PromiseClock } from '@/ui';

export function HomeClaimQueue({ claims, offsetMs, audience }: {
  claims: HomeClaim[];
  offsetMs: number;
  audience: 'partner' | 'staff';
}) {
  return (
    <Card aria-labelledby="claim-queue-title">
      <CardHeader id="claim-queue-title" title="Assigned claims" icon="clipboard" />
      <CardBody>
        {claims.length ? (
          <ul className="pg-list pg-list--divided" role="list">
            {claims.map((claim) => (
              <li className="pg-stack pg-stack--tight" key={claim.number}>
                <div className="pg-cluster pg-cluster--between">
                  <strong>{claim.number} · {claim.line === 'health' ? 'Health' : 'Motor'}</strong>
                  <ClaimStatusChip status={claim.status} audience={audience === 'staff' ? 'staff' : 'customer'} size="sm" />
                </div>
                {claim.startedAt && claim.dueAt ? (
                  <PromiseClock label="Claim deadline" startedAt={claim.startedAt} dueAt={claim.dueAt}
                    pausedAt={claim.pausedAt} pausedReason="on hold" serverNowOffsetMs={offsetMs} compact />
                ) : null}
              </li>
            ))}
          </ul>
        ) : <EmptyState title="No open claims assigned" compact />}
      </CardBody>
    </Card>
  );
}
