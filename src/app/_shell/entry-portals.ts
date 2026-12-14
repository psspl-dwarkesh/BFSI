import type { IconName } from '@/ui';
import type { Portal } from '@/server/core/types';
import type { PortalKey } from '@/server/actions/auth';

type EntryPortal = {
  key: PortalKey;
  portal: Portal;
  icon: IconName;
  name: { en: string; hi: string };
  description: { en: string; hi: string };
  demoProfiles: readonly [string, ...string[]];
};

export const ENTRY_PORTALS = [
  {
    key: 'c', portal: 'customer', icon: 'user', name: { en: 'Customer', hi: 'ग्राहक' },
    description: { en: 'Track a claim, check your coverage or renew a policy.', hi: 'क्लेम की स्थिति देखें, कवरेज जाँचें या पॉलिसी रिन्यू करें।' },
    demoProfiles: ['cust-midclaim'],
  },
  {
    key: 'p', portal: 'partner', icon: 'hospital', name: { en: 'Partner', hi: 'पार्टनर' },
    description: { en: 'Request cashless care, review repairs or manage renewals.', hi: 'कैशलेस इलाज का अनुरोध करें, मरम्मत की समीक्षा करें या रिन्यूअल सँभालें।' },
    demoProfiles: ['partner-hospital', 'partner-garage', 'partner-agent'],
  },
  {
    key: 'ops', portal: 'ops', icon: 'briefcase', name: { en: 'Operations', hi: 'ऑपरेशंस' },
    description: { en: 'Triage claims, review decisions and track payments.', hi: 'क्लेम की प्राथमिकता तय करें, फैसलों की समीक्षा करें और भुगतान ट्रैक करें।' },
    demoProfiles: ['ops-processor', 'ops-manager', 'ops-finance'],
  },
  {
    key: 'admin', portal: 'admin', icon: 'settings', name: { en: 'Admin', hi: 'एडमिन' },
    description: { en: 'Manage access, configure rules and review audit history.', hi: 'ऐक्सेस सँभालें, नियम सेट करें और ऑडिट रिकॉर्ड देखें।' },
    demoProfiles: ['admin', 'admin-rules', 'admin-audit'],
  },
] as const satisfies readonly EntryPortal[];
