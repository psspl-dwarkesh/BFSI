// Plain labels for codes the control console shows: configuration states, user kinds, partner types, channels and
// audit actions. No server imports, so client components (the audit browser) can use them too.

/** Turn a label like `rule_set` into `Rule set`. */
export function sentence(s: string): string {
  const t = s.replace(/_/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}
const CONFIG_STATE_LABELS: Record<string, string> = {
  draft: 'Draft', tested: 'Tested', approved: 'Approved', scheduled: 'Scheduled', live: 'Live', retired: 'Retired', rejected: 'Rejected or withdrawn',
};

/** A configuration state in words: `rejected` reads "Rejected or withdrawn" (a withdrawn draft closes as rejected). */
export function configStateLabel(state: string): string {
  return CONFIG_STATE_LABELS[state] ?? sentence(state);
}

const USER_KIND_LABELS: Record<string, string> = { customer: 'Policyholder', partner: 'Partner', staff: 'Operations staff', admin: 'Control console' };
export const userKindLabel = (kind: string) => USER_KIND_LABELS[kind] ?? sentence(kind);

const PARTNER_TYPE_LABELS: Record<string, string> = {
  hospital: 'Hospital', garage: 'Garage', surveyor: 'Surveyor', investigator: 'Investigator', tpa: 'TPA', agency: 'Agency',
};
export const partnerTypeLabel = (type: string) => PARTNER_TYPE_LABELS[type] ?? sentence(type);

const CHANNEL_LABELS: Record<string, string> = { whatsapp: 'WhatsApp', sms: 'SMS', email: 'Email', app: 'In the app', voice: 'Voice call' };
export const channelLabel = (channel: string) => CHANNEL_LABELS[channel] ?? sentence(channel);

/** Audit action codes in words: `config.approved` reads "Config approved", `kill_switch.on` "Kill switch on". */
const AUDIT_ACTION_LABELS: Record<string, string> = {
  'config.drafted': 'Configuration drafted', 'config.tested': 'Configuration tested', 'config.approved': 'Configuration approved',
  'config.rejected': 'Configuration rejected', 'config.withdrawn': 'Configuration withdrawn', 'config.scheduled': 'Configuration scheduled',
  'config.live': 'Configuration went live', 'config.third_eye': 'Emergency change countersigned',
  'role.requested': 'Role requested', 'role.approved': 'Role approved', 'role.rejected': 'Role request rejected', 'role.revoked': 'Role revoked',
  'access_review.started': 'Access review started', 'access_review.confirm': 'Access confirmed in review', 'access_review.revoke': 'Access revoked in review',
  'kill_switch.on': 'Automatic decisions paused', 'kill_switch.off': 'Automatic decisions resumed',
  'model.stage': 'Model stage changed', 'model.promotion_endorsed': 'Model promotion endorsed',
  'data.revealed': 'Protected field revealed', 'security.break_glass': 'Emergency access used', 'security.break_glass.reviewed': 'Emergency access reviewed',
  'ops.catastrophe.declared': 'Catastrophe declared', 'ops.catastrophe.ended': 'Catastrophe ended', 'user.attributes': 'User details changed',
};
export function auditActionLabel(action: string): string {
  return AUDIT_ACTION_LABELS[action] ?? sentence(action.replace(/\./g, ' '));
}
