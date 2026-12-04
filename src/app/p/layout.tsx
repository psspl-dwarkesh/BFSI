import type { ReactNode } from 'react';
import { requirePortal } from '@/server/portal';
import { navFor } from '@/app/_shell/portal-nav';
import { PortalFrame } from '@/app/_shell/PortalFrame';
import './partner-pages.css';

export const dynamic = 'force-dynamic';

export default async function PartnerLayout({ children }: { children: ReactNode }) {
  const actor = await requirePortal('partner');
  return (
    <PortalFrame portal="partner" actor={actor} sections={navFor('partner', actor)}>
      {children}
    </PortalFrame>
  );
}
