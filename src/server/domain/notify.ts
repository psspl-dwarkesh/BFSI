// Communications (§6.11 proactive status messages, §7.3 consent, quiet hours, language, channel fallback).
// Every send is an immutable row in insure.communications, which also feeds the customer notification centre (C17).

import type { Ctx } from '../db.ts';
import { emit } from '../db.ts';
import { liveConfig, maybeLiveConfig, type MessageTemplate } from '../config.ts';

type Vars = Record<string, string | number | null | undefined>;

function render(text: string, vars: Vars): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    const v = vars[key];
    return v === null || v === undefined ? '' : String(v);
  });
}

const PURPOSE_FOR_CATEGORY: Record<MessageTemplate['category'], string | null> = {
  service: null,          // service updates on an active claim are part of the contract
  transactional: null,
  statutory: null,
  renewal: 'renewal_reminders',
  marketing: 'marketing',
};

export async function notifyParty(ctx: Ctx, input: {
  partyId: string;
  template: string;
  vars?: Vars;
  claimId?: string | null;
  renewalId?: string | null;
  recordRef?: string | null;
  channel?: 'whatsapp' | 'sms' | 'email' | 'app' | 'voice';
}): Promise<{ status: string; channel: string }> {
  const tpl = await maybeLiveConfig<MessageTemplate>('template', input.template, ctx.db);
  if (!tpl) return { status: 'skipped', channel: 'none' };
  const party = await ctx.db.one<{ language: 'en' | 'hi'; preferred_channel: string; marketing_opt_out: boolean; quiet_hours: { from: string; to: string } }>(
    'select language, preferred_channel, marketing_opt_out, quiet_hours from insure.parties where id = $1',
    [input.partyId],
  );
  const consents = await ctx.db.query<{ purpose: string; action: string }>(
    `select distinct on (purpose) purpose, action from insure.consents where party_id = $1 order by purpose, id desc`,
    [input.partyId],
  );
  const granted = (purpose: string) => consents.find((c) => c.purpose === purpose)?.action === 'grant';
  const category = tpl.body.category;
  let status: 'sent' | 'suppressed' = 'sent';
  let suppressedReason: string | null = null;

  if (tpl.body.compliance !== 'approved') { status = 'suppressed'; suppressedReason = 'Template not approved by compliance'; }
  const purpose = PURPOSE_FOR_CATEGORY[category];
  if (status === 'sent' && purpose && !granted(purpose)) { status = 'suppressed'; suppressedReason = `No consent for ${purpose.replace('_', ' ')}`; }
  if (status === 'sent' && category === 'marketing' && party.marketing_opt_out) { status = 'suppressed'; suppressedReason = 'Customer opted out of offers'; }
  if (status === 'sent' && (category === 'marketing' || category === 'renewal') && input.renewalId) {
    const r = await ctx.db.maybe<{ reminders_suppressed: boolean; suppress_reason: string | null }>(
      'select reminders_suppressed, suppress_reason from insure.renewals where id = $1', [input.renewalId]);
    if (r?.reminders_suppressed && category === 'marketing') { status = 'suppressed'; suppressedReason = r.suppress_reason ?? 'Sales messages paused'; }
  }
  if (status === 'sent' && category === 'marketing') {
    const open = await ctx.db.maybe<{ n: number }>(
      "select count(*)::int as n from insure.grievances where party_id = $1 and status not in ('resolved','closed')", [input.partyId]);
    if ((open?.n ?? 0) > 0) { status = 'suppressed'; suppressedReason = 'Open complaint: no promotional messages (§7.10)'; }
  }
  if (status === 'sent' && purpose === null && category !== 'statutory' && consents.some((c) => c.purpose === 'claims_service' && c.action === 'withdraw')) {
    // Claim service consent withdrawn: in-app only.
    input.channel = 'app';
  }

  const whatsappAllowed = granted('whatsapp');
  const preferred = input.channel ?? (party.preferred_channel === 'whatsapp' && !whatsappAllowed ? 'sms' : party.preferred_channel);
  const channel = tpl.body.channels.includes(preferred as never) ? preferred : (tpl.body.channels[0] ?? 'app');
  const lang = party.language === 'hi' ? 'hi' : 'en';
  const text = tpl.body[lang];

  await ctx.db.query(
    `insert into insure.communications(party_id, template_key, template_version, channel, language, subject, body, record_ref, claim_id, renewal_id, category, status, suppressed_reason, sent_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
    [input.partyId, input.template, tpl.version, channel, lang, render(text.subject, input.vars ?? {}), render(text.body, input.vars ?? {}),
      input.recordRef ?? null, input.claimId ?? null, input.renewalId ?? null, category, status, suppressedReason, ctx.now.toISOString()],
  );
  // Mirror into the in-app notification centre when the main send went to an external channel.
  if (status === 'sent' && channel !== 'app') {
    await ctx.db.query(
      `insert into insure.communications(party_id, template_key, template_version, channel, language, subject, body, record_ref, claim_id, renewal_id, category, status, sent_at)
       values ($1,$2,$3,'app',$4,$5,$6,$7,$8,$9,$10,'delivered',$11)`,
      [input.partyId, input.template, tpl.version, lang, render(text.subject, input.vars ?? {}), render(text.body, input.vars ?? {}),
        input.recordRef ?? null, input.claimId ?? null, input.renewalId ?? null, category, ctx.now.toISOString()],
    );
  }
  emit(ctx, status === 'sent' ? 'communication.sent' : 'communication.suppressed', { partyId: input.partyId, claimId: input.claimId, renewalId: input.renewalId, recordRef: input.recordRef }, { template: input.template, channel, reason: suppressedReason });
  return { status, channel };
}

export async function notifyUser(ctx: Ctx, input: { userId: string; template: string; vars?: Vars; claimId?: string | null; recordRef?: string | null }) {
  const tpl = await liveConfig<MessageTemplate>('template', input.template, ctx.db).catch(() => null);
  const subject = tpl ? render(tpl.body.en.subject, input.vars ?? {}) : input.template;
  const body = tpl ? render(tpl.body.en.body, input.vars ?? {}) : JSON.stringify(input.vars ?? {});
  await ctx.db.query(
    `insert into insure.communications(user_id, template_key, template_version, channel, language, subject, body, record_ref, claim_id, category, status, sent_at)
     values ($1,$2,$3,'app','en',$4,$5,$6,$7,'service','delivered',$8)`,
    [input.userId, input.template, tpl?.version ?? 1, subject, body, input.recordRef ?? null, input.claimId ?? null, ctx.now.toISOString()],
  );
}
