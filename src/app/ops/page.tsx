import type { Metadata } from 'next';
import { clockOffsetMs } from '@/server/clock';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { homeClaims } from '@/server/read/portal-home';
import { PageHeader } from '@/ui';
import { HomeClaimQueue } from '../_shell/HomeClaimQueue';
import { roleLabel } from '../_shell/PortalFrame';

export const metadata: Metadata = { title: 'My queue' };

export default async function OpsHome() {
  const actor = await requirePortal('ops');
  const { claims, offsetMs } = await read(async (db, at) => ({
    offsetMs: await clockOffsetMs(),
    claims: await homeClaims(db, actor, at),
  }));

  return (
    <div className="pg">
      <PageHeader title="My queue" subtitle={roleLabel(actor)} />
      <HomeClaimQueue claims={claims} offsetMs={offsetMs} audience="staff" />
    </div>
  );
}
