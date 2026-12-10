// Navigation for each front door, filtered by the signed-in roles. One place so every page and the shell agree
// on routes (§18 page inventory). A link with `roles` shows only if the user has one of them (or is a compliance
// auditor, who can read everything).
import type { Role, UserActor } from '@/server/core/types';
import type { ShellNavSection } from '@/ui';

type Link = { href: string; label: string; icon: ShellNavSection['links'][number]['icon']; roles?: Role[] };
type Section = { label: string; links: Link[] };

function visible(actor: UserActor, link: Link): boolean {
  if (!link.roles) return true;
  return actor.roles.some((r) => link.roles!.includes(r)) || actor.roles.includes('compliance_auditor');
}

export function navFor(portal: 'customer' | 'partner' | 'ops' | 'admin', actor: UserActor): ShellNavSection[] {
  const raw = SECTIONS[portal](actor);
  return raw
    .map((s) => ({ label: s.label, links: s.links.filter((l) => visible(actor, l)) }))
    .filter((s) => s.links.length > 0);
}

const SECTIONS: Record<'customer' | 'partner' | 'ops' | 'admin', (actor: UserActor) => Section[]> = {
  customer: () => [
    { label: 'Overview', links: [
      { href: '/c', label: 'Dashboard', icon: 'home' },
    ] },
    { label: 'My cover', links: [
      { href: '/c/policies', label: 'Policies', icon: 'umbrella' },
      { href: '/c/plans', label: 'Plans', icon: 'layers' },
      { href: '/c/claims', label: 'Claims', icon: 'file-text' },
    ] },
    { label: 'Actions', links: [
      { href: '/c/claims/new', label: 'Start a claim', icon: 'plus' },
      { href: '/c/renew', label: 'Renew', icon: 'refresh' },
      { href: '/c/network', label: 'Find a hospital or garage', icon: 'map-pin' },
      { href: '/c/payments', label: 'Payments & mandates', icon: 'bank' },
      { href: '/c/assistant', label: 'AI insights', icon: 'sparkle' },
    ] },
    { label: 'Account', links: [
      { href: '/c/requests', label: 'Policy changes', icon: 'edit' },
      { href: '/c/grievances', label: 'Complaints', icon: 'gavel' },
      { href: '/c/notifications', label: 'Notifications', icon: 'bell' },
      { href: '/c/profile', label: 'Profile & consent', icon: 'user' },
      { href: '/c/help', label: 'Help & guides', icon: 'help' },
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
      { href: '/ops', label: 'Dashboard', icon: 'home' },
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
      { href: '/admin/assistant', label: 'AI insights', icon: 'sparkle' },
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
      { href: '/admin/plans', label: 'Plans & pricing', icon: 'layers', roles: ['rules_configurator', 'threshold_owner', 'model_owner'] },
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
