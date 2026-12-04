// Pure SLA / promise-clock maths, shared by server components (queue rails) and the client PromiseClock.

export type SlaTone = 'good' | 'warning' | 'critical' | 'neutral';

export interface SlaInput {
  startedAt: string | number | Date;
  dueAt: string | number | Date;
  /** When set, the clock is frozen at this instant (e.g. waiting for the customer). */
  pausedAt?: string | number | Date | null;
  /** Current time in ms. Pass it explicitly so server and client agree. */
  now: number;
}

export interface SlaState {
  tone: SlaTone;
  /** Milliseconds left until due; negative once breached. */
  remainingMs: number;
  /** Share of the window still left, clamped 0..1. */
  remainingFraction: number;
  breached: boolean;
  paused: boolean;
  totalMs: number;
}

const ms = (v: string | number | Date) => (v instanceof Date ? v.getTime() : typeof v === 'number' ? v : Date.parse(v));

/** Warning below 25% of the window remaining, critical once breached (requirements §21.1). */
export function slaState({ startedAt, dueAt, pausedAt, now }: SlaInput): SlaState {
  const start = ms(startedAt);
  const due = ms(dueAt);
  const paused = pausedAt !== undefined && pausedAt !== null && pausedAt !== '';
  const at = paused ? ms(pausedAt as string | number | Date) : now;
  const totalMs = Math.max(1, due - start);
  const remainingMs = due - at;
  const remainingFraction = Math.min(1, Math.max(0, remainingMs / totalMs));
  const breached = remainingMs <= 0;
  let tone: SlaTone;
  if (paused && !breached) tone = 'neutral';
  else if (breached) tone = 'critical';
  else if (remainingFraction < 0.25) tone = 'warning';
  else tone = 'good';
  return { tone, remainingMs, remainingFraction, breached, paused, totalMs };
}

/** Convenience for queue rails: just the tone. */
export function slaTone(input: SlaInput): SlaTone {
  return slaState(input).tone;
}
