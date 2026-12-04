import type { ReactNode } from 'react';
import { requirePortal } from '@/server/portal';
import { navFor } from '@/app/_shell/portal-nav';
import { PortalFrame } from '@/app/_shell/PortalFrame';
import './ops-pages.css';

export const dynamic = 'force-dynamic';

export default async function OpsLayout({ children }: { children: ReactNode }) {
  const actor = await requirePortal('ops');
  return (
    <PortalFrame portal="ops" actor={actor} sections={navFor('ops', actor)}>
      {children}
    </PortalFrame>
  );
}
