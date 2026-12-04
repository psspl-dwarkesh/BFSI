import type { Metadata } from 'next';
import { formatDate } from '@/i18n';
import { clockOffsetMs } from '@/server/clock';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { partnerHome } from '@/server/read/portal-home';
import { Card, CardBody, CardHeader, EmptyState, PageHeader, RenewalStatusChip } from '@/ui';
import { HomeClaimQueue } from '../_shell/HomeClaimQueue';

export const metadata: Metadata = { title: 'Partner dashboard' };

export default async function PartnerHome() {
  const actor = await requirePortal('partner');
  const { offsetMs, claims, announcements, renewals } = await read(async (db, at) => ({
    offsetMs: await clockOffsetMs(),
    ...await partnerHome(db, actor, at),
  }));

  return (
    <div className="pg">
      <PageHeader title="Partner dashboard" subtitle={actor.partnerName ?? actor.name} />
      <div className="pg-grid pg-grid--wide">
        <HomeClaimQueue claims={claims} offsetMs={offsetMs} audience="partner" />
        <Card aria-labelledby="partner-announcements-title">
          <CardHeader id="partner-announcements-title" title="Network announcements" icon="bell" />
          <CardBody>
            {announcements.length ? (
              <ul className="pg-list pg-list--divided" role="list">
                {announcements.map(({ id, title, body }) => (
                  <li className="pg-stack pg-stack--tight" key={id}><strong>{title}</strong><p>{body}</p></li>
                ))}
              </ul>
            ) : <EmptyState title="No announcements" compact />}
          </CardBody>
        </Card>
      </div>
      {renewals ? (
        <Card aria-labelledby="partner-renewals-title">
          <CardHeader id="partner-renewals-title" title="Upcoming renewals in your book" icon="refresh" />
          <CardBody>
            {renewals.length ? (
              <ul className="pg-list pg-list--divided" role="list">
                {renewals.map((renewal) => (
                  <li className="pg-cluster pg-cluster--between" key={renewal.number}>
                    <span><strong>{renewal.number}</strong> · Due {formatDate(renewal.dueDate)}</span>
                    <RenewalStatusChip status={renewal.status} size="sm" />
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="No upcoming renewals" compact />}
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}
