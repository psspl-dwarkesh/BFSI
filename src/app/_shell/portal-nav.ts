// Navigation for each front door, filtered by the signed-in roles. One place so every page and the shell agree
// on routes (§18 page inventory). A link with `roles` shows only if the user has one of them (or is a compliance
// auditor, who can read everything).
import type { Role, UserActor } from '@/server/core/types';
import type { Locale } from '@/i18n/shared';
import type { ShellNavSection } from '@/ui';

// `hi` is the Hindi label, used when the signed-in person reads the portal in Hindi. Customer links carry one each.
type Link = { href: string; label: string; hi?: string; icon: ShellNavSection['links'][number]['icon']; roles?: Role[] };
type Section = { label: string; hi?: string; links: Link[] };

function visible(actor: UserActor, link: Link): boolean {
  if (!link.roles) return true;
  return actor.roles.some((r) => link.roles!.includes(r)) || actor.roles.includes('compliance_auditor');
}

export function navFor(portal: 'customer' | 'partner' | 'ops' | 'admin', actor: UserActor, locale: Locale = 'en'): ShellNavSection[] {
  const raw = SECTIONS[portal](actor);
  const say = (x: { label: string; hi?: string }) => (locale === 'hi' && x.hi ? x.hi : x.label);
  return raw
    .map((s) => ({
      label: say(s),
      links: s.links.filter((l) => visible(actor, l)).map(({ href, icon, roles, ...l }) => ({ href, icon, roles, label: say(l) })),
    }))
    .filter((s) => s.links.length > 0);
}

const SECTIONS: Record<'customer' | 'partner' | 'ops' | 'admin', (actor: UserActor) => Section[]> = {
  customer: () => [
    { label: 'Overview', hi: 'सारांश', links: [
      { href: '/c', label: 'Dashboard', hi: 'डैशबोर्ड', icon: 'home' },
    ] },
    { label: 'My cover', hi: 'मेरा कवर', links: [
      { href: '/c/policies', label: 'Policies', hi: 'पॉलिसियाँ', icon: 'umbrella' },
      { href: '/c/plans', label: 'Plans', hi: 'प्लान', icon: 'layers' },
      { href: '/c/claims', label: 'Claims', hi: 'क्लेम', icon: 'file-text' },
    ] },
    { label: 'Actions', hi: 'कार्य', links: [
      { href: '/c/claims/new', label: 'Start a claim', hi: 'नया क्लेम दर्ज करें', icon: 'plus' },
      { href: '/c/renew', label: 'Renew', hi: 'रिन्यूअल', icon: 'refresh' },
      { href: '/c/network', label: 'Find a hospital or garage', hi: 'अस्पताल या गैराज खोजें', icon: 'map-pin' },
      { href: '/c/payments', label: 'Payments & mandates', hi: 'भुगतान और मैंडेट', icon: 'bank' },
      { href: '/c/assistant', label: 'AI insights', hi: 'AI इनसाइट्स', icon: 'sparkle' },
    ] },
    { label: 'Account', hi: 'खाता', links: [
      { href: '/c/requests', label: 'Policy changes', hi: 'पॉलिसी में बदलाव', icon: 'edit' },
      { href: '/c/grievances', label: 'Complaints', hi: 'शिकायत केंद्र', icon: 'gavel' },
      { href: '/c/notifications', label: 'Notifications', hi: 'सूचनाएँ', icon: 'bell' },
      { href: '/c/profile', label: 'Profile & consent', hi: 'प्रोफ़ाइल और सहमति', icon: 'user' },
      { href: '/c/help', label: 'Help & guides', hi: 'मदद और गाइड', icon: 'help' },
    ] },
  ],
  partner: () => [
    { label: 'Overview', links: [
      { href: '/p', label: 'Dashboard', icon: 'home' },
    ] },
    { label: 'Work', links: [
      { href: '/p/preauth', label: 'Pre-authorisation', icon: 'heart-pulse', roles: ['hospital_desk', 'tpa'] },
      { href: '/p/discharge', label: 'Discharge & billing', icon: 'receipt', roles: ['hospital_desk', 'tpa'] },
      { href: '/p/estimates', label: 'Estimate desk', icon: 'wrench', roles: ['garage'] },
      { href: '/p/repairs', label: 'Repairs & delivery', icon: 'car', roles: ['garage'] },
      { href: '/p/surveys', label: 'Survey assignments', icon: 'clipboard', roles: ['surveyor'] },
      { href: '/p/cases', label: 'Investigation casefile', icon: 'search', roles: ['investigator'] },
    ] },
    { label: 'Book', links: [
      { href: '/p/book', label: 'Customer book', icon: 'users', roles: ['agent'] },
      { href: '/p/worklist', label: 'Renewal worklist', icon: 'list', roles: ['agent'] },
      { href: '/p/assist', label: 'Assist a customer', icon: 'user-check', roles: ['agent'] },
    ] },
    { label: 'Money', links: [
      { href: '/p/payments', label: 'Payments', icon: 'rupee' },
    ] },
    { label: 'Account', links: [
      { href: '/p/profile', label: 'Partner profile', icon: 'briefcase' },
    ] },
  ],
  ops: () => [
    { label: 'Overview', links: [
      { href: '/ops', label: 'My queue', icon: 'home' },
      { href: '/ops/customers', label: 'Customer 360', icon: 'users', roles: ['contact_centre', 'claims_manager', 'retention_specialist', 'grievance_officer', 'renewal_ops'] },
    ] },
    { label: 'Claims', links: [
      { href: '/ops/claims', label: 'Claims', icon: 'file-text' },
      { href: '/ops/adjudication', label: 'Adjudication', icon: 'scale', roles: ['claims_processor', 'senior_processor', 'claims_manager', 'medical_officer', 'motor_assessor'] },
      { href: '/ops/approvals', label: 'Approvals', icon: 'check-circle', roles: ['claims_manager', 'review_committee', 'senior_processor'] },
      { href: '/ops/medical', label: 'Medical officer', icon: 'heart-pulse', roles: ['medical_officer'] },
      { href: '/ops/underwriting', label: 'Underwriting', icon: 'clipboard', roles: ['underwriter'] },
    ] },
    { label: 'Risk', links: [
      { href: '/ops/fraud', label: 'Fraud alerts', icon: 'shield-check', roles: ['fraud_investigator', 'claims_manager'] },
      { href: '/ops/retention', label: 'Retention', icon: 'activity', roles: ['retention_specialist', 'claims_manager', 'renewal_ops'] },
    ] },
    { label: 'Money', links: [
      { href: '/ops/payments', label: 'Payment operations', icon: 'bank', roles: ['finance_officer', 'claims_manager'] },
    ] },
    { label: 'Service', links: [
      { href: '/ops/requests', label: 'Service requests', icon: 'edit', roles: ['contact_centre', 'renewal_ops', 'claims_manager', 'underwriter'] },
      { href: '/ops/grievances', label: 'Grievance desk', icon: 'gavel', roles: ['grievance_officer', 'claims_manager'] },
      { href: '/ops/renewals', label: 'Renewal campaigns', icon: 'trend-up', roles: ['renewal_ops', 'claims_manager'] },
    ] },
    { label: 'Oversight', links: [
      { href: '/ops/dashboards', label: 'Manager dashboards', icon: 'chart', roles: ['claims_manager'] },
      { href: '/ops/analytics', label: 'Claims analytics', icon: 'trend-up', roles: ['claims_manager'] },
      { href: '/ops/reports', label: 'Regulatory report', icon: 'scale', roles: ['claims_manager', 'grievance_officer', 'finance_officer'] },
      { href: '/ops/scorecard', label: 'Value scorecard', icon: 'chart', roles: ['claims_manager'] },
      { href: '/ops/team', label: 'Team & access', icon: 'users', roles: ['claims_manager'] },
    ] },
  ],
  admin: () => [
    { label: 'Overview', links: [
      { href: '/admin', label: 'Dashboard', icon: 'home' },
      { href: '/admin/assistant', label: 'Ask the console', icon: 'sparkle' },
    ] },
    { label: 'People', links: [
      { href: '/admin/users', label: 'Users & roles', icon: 'users', roles: ['user_admin', 'security_admin'] },
      { href: '/admin/access', label: 'Access reviews', icon: 'user-check', roles: ['security_admin', 'user_admin'] },
      { href: '/admin/users/import', label: 'Import policyholders', icon: 'upload', roles: ['user_admin', 'security_admin'] },
    ] },
    { label: 'Decisioning', links: [
      { href: '/admin/rules', label: 'Rules studio', icon: 'sliders', roles: ['rules_configurator'] },
      { href: '/admin/thresholds', label: 'Thresholds', icon: 'toggle', roles: ['threshold_owner'] },
      { href: '/admin/templates', label: 'Templates', icon: 'mail', roles: ['template_admin'] },
      { href: '/admin/models', label: 'Model registry', icon: 'activity', roles: ['model_owner'] },
    ] },
    { label: 'Network', links: [
      { href: '/admin/network', label: 'Partner network', icon: 'hospital', roles: ['network_admin'] },
    ] },
    { label: 'Oversight', links: [
      { href: '/admin/audit', label: 'Audit explorer', icon: 'history', roles: ['compliance_auditor', 'security_admin'] },
      { href: '/admin/health', label: 'System health', icon: 'power', roles: ['integration_admin', 'security_admin'] },
    ] },
  ],
};
