import type { ReactNode } from 'react';
import { getLocale } from '@/i18n';
import { requirePortal } from '@/server/portal';
import { navFor } from '@/app/_shell/portal-nav';
import { PortalFrame } from '@/app/_shell/PortalFrame';
import './customer-pages.css';

export const dynamic = 'force-dynamic';

export default async function CustomerLayout({ children }: { children: ReactNode }) {
  const [actor, locale] = await Promise.all([requirePortal('customer'), getLocale()]);
  return (
    <PortalFrame portal="customer" actor={actor} sections={navFor('customer', actor, locale)}>
      {children}
    </PortalFrame>
  );
}
