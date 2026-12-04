// Message variables shared by several renewal messages (bilingual text variables carry an `_hi` twin) and staff
// alerts by role. Facts only: dates and amounts, never urgency (§12.1 conduct).

import type { Ctx } from '../../db.ts';
import type { Role } from '../../core/types.ts';
import { formatINR } from '../../core/money.ts';
import { notifyUser } from '../notify.ts';
import type { RenewalRow } from './common.ts';
import { fmtDay } from './rules.ts';

export function money(paise: number): string {
  return formatINR(paise);
}

/** What the customer has earned: cumulative bonus (health) or no-claim bonus (motor). */
export function bonusVars(r: RenewalRow): { bonus: string; bonus_hi: string } {
  if (r.line === 'motor') {
    return r.ncb_percent > 0
      ? { bonus: `a ${r.ncb_percent}% no-claim bonus`, bonus_hi: `${r.ncb_percent}% नो-क्लेम बोनस` }
      : { bonus: 'no no-claim bonus yet', bonus_hi: 'अभी तक कोई नो-क्लेम बोनस नहीं' };
  }
  return r.cumulative_bonus_paise > 0
    ? { bonus: `a cumulative bonus of ${money(r.cumulative_bonus_paise)} on your sum insured`, bonus_hi: `बीमा राशि पर ${money(r.cumulative_bonus_paise)} का संचयी बोनस` }
    : { bonus: 'continuous cover since ' + fmtDay(r.first_inception), bonus_hi: `${fmtDay(r.first_inception)} से लगातार कवर` };
}

/** What a late renewal puts at risk, stated as facts. */
export function atRiskVars(r: RenewalRow): { at_risk: string; at_risk_hi: string } {
  if (r.line === 'motor') {
    const ncb = r.ncb_percent > 0 ? `your ${r.ncb_percent}% no-claim bonus and ` : '';
    const ncbHi = r.ncb_percent > 0 ? `आपका ${r.ncb_percent}% नो-क्लेम बोनस और ` : '';
    return { at_risk: `${ncb}the legal cover you need to drive`, at_risk_hi: `${ncbHi}गाड़ी चलाने के लिए ज़रूरी कानूनी कवर` };
  }
  const bonus = r.cumulative_bonus_paise > 0 ? ` and your ${money(r.cumulative_bonus_paise)} cumulative bonus` : '';
  const bonusHi = r.cumulative_bonus_paise > 0 ? ` और आपका ${money(r.cumulative_bonus_paise)} संचयी बोनस` : '';
  return {
    at_risk: `your waiting-period credit built up since ${fmtDay(r.first_inception)}${bonus}`,
    at_risk_hi: `${fmtDay(r.first_inception)} से जमा प्रतीक्षा अवधि का क्रेडिट${bonusHi}`,
  };
}

/** What continuity means for this policy after a lapse. */
export function continuityVars(r: RenewalRow): { continuity: string; continuity_hi: string } {
  if (r.line === 'motor') {
    return r.ncb_percent > 0
      ? { continuity: `your ${r.ncb_percent}% no-claim bonus (kept for 90 days after expiry)`, continuity_hi: `आपका ${r.ncb_percent}% नो-क्लेम बोनस (समाप्ति के बाद 90 दिन तक सुरक्षित)` }
      : { continuity: 'your insurance history with us', continuity_hi: 'हमारे साथ आपका बीमा इतिहास' };
  }
  return {
    continuity: `waiting periods already served since ${fmtDay(r.first_inception)}`,
    continuity_hi: `${fmtDay(r.first_inception)} से पूरी की गई प्रतीक्षा अवधि`,
  };
}

/** Cover during grace, from the product rule `graceCover` (default: no claims for treatment starting in grace). */
export function graceCoverVars(r: RenewalRow): { grace_cover: string; grace_cover_hi: string } {
  if (r.line === 'motor') {
    return { grace_cover: 'motor cover has no grace period, so the vehicle is uninsured until you renew', grace_cover_hi: 'मोटर कवर में ग्रेस अवधि नहीं होती, इसलिए रिन्यू करने तक वाहन बीमित नहीं है' };
  }
  return r.product_rules.graceCover === true
    ? { grace_cover: 'your cover continues', grace_cover_hi: 'आपका कवर जारी रहता है' }
    : {
      grace_cover: 'claims for treatment that starts in the grace period are not paid, but your continuity benefits are kept if you renew',
      grace_cover_hi: 'ग्रेस अवधि में शुरू हुए इलाज के क्लेम का भुगतान नहीं होता, पर रिन्यू करने पर आपके निरंतरता लाभ बने रहते हैं',
    };
}

/** Staff alert to up to five active users holding a role within the renewal's line (the queue task is the source of truth). */
export async function notifyRole(ctx: Ctx, role: Role, r: RenewalRow, template: string, vars: Record<string, string | number>) {
  const users = await ctx.db.query<{ id: string }>(
    `select u.id from insure.users u join insure.role_assignments ra on ra.user_id = u.id and ra.role = $1 and ra.status = 'active'
      where u.active and $2 = any(u.lines) and not exists (select 1 from insure.user_conflicts uc where uc.user_id = u.id and uc.party_id = $3)
      order by u.display_name limit 5`, [role, r.line, r.party_id]);
  for (const u of users) await notifyUser(ctx, { userId: u.id, template, recordRef: r.renewal_no, vars });
  return users.length;
}
