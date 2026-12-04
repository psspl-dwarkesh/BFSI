// Renewal reminder cadence, contact guardrails and behaviour-driven follow-ups (requirements §7.3 REN-03, §7.9 REN-09).
// All clock arithmetic is in IST (UTC+05:30) and driven by the caller's `asOf`; nothing reads the system clock.

/** Days before expiry on which a reminder goes out (§7.3, configurable). Grace-period dailies follow as -1, -2, … */
export const REMINDER_OFFSETS = [60, 30, 15, 7, 3, 1, 0] as const;

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** IST calendar date (YYYY-MM-DD) of an ISO date or date-time. A bare date is taken as already being an IST date. */
function istDate(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return new Date(Date.parse(value) + IST_OFFSET_MS).toISOString().slice(0, 10);
}

function daysBetween(fromDate: string, toDate: string): number {
  return Math.round((Date.parse(`${toDate}T00:00:00Z`) - Date.parse(`${fromDate}T00:00:00Z`)) / DAY_MS);
}

/** Grace-period reminder offsets: one a day, as negative days past expiry. */
export function graceOffsets(graceDays: number): number[] {
  return Array.from({ length: Math.max(0, Math.floor(graceDays)) }, (_, i) => -(i + 1));
}

/**
 * Reminder offsets due now and not yet sent. Each scheduled offset owns the window up to the next one, so a run
 * that missed a day still catches up, but stale offsets whose window has passed are skipped rather than sent in a
 * burst. Before expiry at most one offset is due; in grace the day's own offset (negative) is due; after grace,
 * nothing (the lapse and win-back journey takes over).
 */
export function dueReminders(dueDate: string, asOf: string, alreadySent: number[], graceDays: number): number[] {
  const daysLeft = daysBetween(istDate(asOf), istDate(dueDate));
  const sent = new Set(alreadySent);
  if (daysLeft >= 0) {
    const reached = REMINDER_OFFSETS.filter((o) => o >= daysLeft);
    if (!reached.length) return [];
    const current = Math.min(...reached);
    return sent.has(current) ? [] : [current];
  }
  const intoGrace = -daysLeft;
  if (intoGrace > Math.floor(graceDays)) return [];
  return sent.has(-intoGrace) ? [] : [-intoGrace];
}

// ------------------------------------------------------------------ contact guardrails

/**
 * statutory: the regulatory renewal notice. service: claim, payment and policy servicing messages.
 * reminder: renewal reminders beyond the statutory notice. marketing: offers, cross-sell, win-back promotions.
 */
export type ContactCategory = 'statutory' | 'service' | 'reminder' | 'marketing';

export type CanContactInput = {
  asOf: string;
  /** IST wall-clock window when no message is sent, e.g. { from: '21:00', to: '09:00' } (may wrap midnight). */
  quietHours: { from: string; to: string };
  sentThisWeek: number;
  weeklyCap: number;
  /** Consent recorded for this channel. */
  consentGranted: boolean;
  /** The number is on the telecom do-not-disturb register. */
  dndRegistered: boolean;
  category: ContactCategory;
};

export type CanContactResult = { allowed: boolean; reason?: string; sendAfter?: string };

function minutesOf(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) throw new Error(`Invalid time "${hhmm}", expected HH:MM`);
  return Number(m[1]) * 60 + Number(m[2]);
}

function inQuietHours(minuteOfDay: number, from: number, to: number): boolean {
  if (from === to) return false;
  return from < to ? minuteOfDay >= from && minuteOfDay < to : minuteOfDay >= from || minuteOfDay < to;
}

/** ISO string with the IST offset for an IST wall-clock instant expressed as ms since epoch (shifted by +05:30). */
function istIso(istMs: number): string {
  return `${new Date(istMs).toISOString().slice(0, 19)}+05:30`;
}

/** First IST instant at or after `istMs` that is outside quiet hours. */
function nextOpenIst(istMs: number, from: number, to: number): number {
  const minute = Math.floor((istMs % DAY_MS) / 60_000);
  if (!inQuietHours(minute, from, to)) return istMs;
  const dayStart = istMs - (istMs % DAY_MS);
  const end = dayStart + to * 60_000;
  return end > istMs ? end : end + DAY_MS;
}

/** Service and statutory messages are not counted against the weekly cap (§7.3); consent applies to every category. */
export function canContact(input: CanContactInput): CanContactResult {
  const from = minutesOf(input.quietHours.from);
  const to = minutesOf(input.quietHours.to);
  const istMs = Date.parse(input.asOf) + IST_OFFSET_MS;
  const exempt = input.category === 'statutory' || input.category === 'service';

  if (!input.consentGranted) {
    return {
      allowed: false,
      reason: input.category === 'statutory'
        ? 'No consent recorded for this channel: send the statutory notice through a consented channel or by post'
        : 'No consent recorded for this channel',
    };
  }
  if (input.dndRegistered && input.category === 'marketing') {
    return { allowed: false, reason: 'Number is on the do-not-disturb register: promotional messages are not allowed' };
  }
  if (!exempt && input.sentThisWeek >= input.weeklyCap) {
    // Weeks run Monday to Sunday, IST.
    const weekday = new Date(istMs).getUTCDay(); // 0 = Sunday
    const daysToMonday = ((8 - weekday) % 7) || 7;
    const mondayStart = istMs - (istMs % DAY_MS) + daysToMonday * DAY_MS;
    return {
      allowed: false,
      reason: `Weekly message cap reached (${input.sentThisWeek} of ${input.weeklyCap})`,
      sendAfter: istIso(nextOpenIst(mondayStart, from, to)),
    };
  }
  const minute = Math.floor((istMs % DAY_MS) / 60_000);
  if (inQuietHours(minute, from, to)) {
    return {
      allowed: false,
      reason: `Quiet hours (${input.quietHours.from}–${input.quietHours.to} IST)`,
      sendAfter: istIso(nextOpenIst(istMs, from, to)),
    };
  }
  return { allowed: true };
}

// ------------------------------------------------------------------ behaviour-driven follow-ups (§7.9)

export const FOLLOW_UP_TRIGGERS = [
  'reminder_not_opened', 'quote_viewed_not_paid', 'journey_abandoned', 'payment_failed', 'claim_or_complaint',
  'call_back_requested', 'grace_entered', 'lapsed',
] as const;
export type FollowUpTrigger = (typeof FOLLOW_UP_TRIGGERS)[number];

export type FollowUp = {
  trigger: FollowUpTrigger;
  /** Staff-facing summary of the response. */
  response: string;
  steps: string[];
  /** Hours after the trigger before the follow-up goes (0 = immediately). */
  delayHours: number;
  switchChannel: boolean;
  pauseSalesMessages: boolean;
  createTask: boolean;
  routeTo?: 'service_recovery' | 'reinstatement';
  /** How long the sequence runs, where it is bounded. */
  durationDays?: number;
};

/** Premium at or above which a failed payment also creates an agent task (default ₹50,000). */
export const HIGH_PREMIUM_TASK_PAISE = 5_000_000;

export function followUpForTrigger(
  trigger: FollowUpTrigger,
  context: { premiumPaise?: number; highPremiumPaise?: number; graceDays?: number } = {},
): FollowUp {
  const base = { trigger, delayHours: 0, switchChannel: false, pauseSalesMessages: false, createTask: false };
  switch (trigger) {
    case 'reminder_not_opened':
      return { ...base, response: 'Switch channel and try a different time of day', steps: ['Send on the next preferred channel', 'Move the send time to when the customer usually responds'], switchChannel: true };
    case 'quote_viewed_not_paid':
      return { ...base, response: 'Follow up in 24 hours answering the likely objection (price or cover)', steps: ['Answer the price objection with the "why your premium changed" view and options', 'Answer the cover objection with what the policy paid this year'], delayHours: 24 };
    case 'journey_abandoned':
      return { ...base, response: 'Send a link that resumes the journey at the same step', steps: ['Send a secure resume link to the saved step'] };
    case 'payment_failed': {
      const high = (context.premiumPaise ?? 0) >= (context.highPremiumPaise ?? HIGH_PREMIUM_TASK_PAISE);
      return {
        ...base,
        response: high ? 'Immediate retry link, an alternative method and an agent task (high premium)' : 'Immediate retry link and an alternative payment method',
        steps: ['Send an immediate retry link', 'Offer another payment method', ...(high ? ['Create an agent task to help complete payment'] : [])],
        createTask: high,
      };
    }
    case 'claim_or_complaint':
      return { ...base, response: 'Pause sales messages and route to service recovery (claims-to-renewal playbook)', steps: ['Pause sales and offer messages', 'Route to service recovery and apply the claims-to-renewal playbook'], pauseSalesMessages: true, routeTo: 'service_recovery' };
    case 'call_back_requested':
      return { ...base, response: 'Create a call-back task for the requested time', steps: ['Create a task for the requested time with the last contact outcome'], createTask: true };
    case 'grace_entered':
      return { ...base, response: 'Daily countdown showing what is at risk', steps: ['Send a daily countdown with what is lost on lapse (bonus, waiting-period credit, legal cover to drive)'], durationDays: context.graceDays };
    case 'lapsed':
      return { ...base, response: 'Offer reinstatement or a new-policy journey, then a win-back sequence for up to 90 days', steps: ['Offer the reinstatement or new-policy journey', 'Run the win-back sequence for up to 90 days'], routeTo: 'reinstatement', durationDays: 90 };
  }
}
