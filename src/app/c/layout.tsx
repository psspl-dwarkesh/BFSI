import type { ReactNode } from 'react';
import { requirePortal } from '@/server/portal';
import { navFor } from '@/app/_shell/portal-nav';
import { PortalFrame } from '@/app/_shell/PortalFrame';
import './customer-pages.css';

export const dynamic = 'force-dynamic';

export default async function CustomerLayout({ children }: { children: ReactNode }) {
  const actor = await requirePortal('customer');
  return (
    <PortalFrame portal="customer" actor={actor} sections={navFor('customer', actor)}>
      {children}
    </PortalFrame>
  );
}
