// The audit explorer's chain verdict (pure, no database), kept apart from the server-only reads so it can be tested.

export type AdminAuditRow = {
  id: string;
  at: string;
  actor: string;
  actorLabel: string | null;
  action: string;
  recordType: string;
  recordRef: string | null;
  reason: string | null;
  prevHash: string | null;
  hash: string;
  /** Position in the commit-ordered chain; null for events written before positions were recorded. */
  seq: string | null;
  /** The stored hash recomputes from the event's own fields and its prev_hash. */
  hashValid: boolean;
  /** prev_hash names an event on record (or this is the first event). */
  linked: boolean;
};

/**
 * Whether the fetched events (newest first) hold together: each hash recomputes and points at an event on record,
 * and events that carry a chain position link to the one immediately before them. Older events (no position) may fork where
 * two writes once raced; they still link, and any edit to one would break its own hash.
 */
export function auditChainIntact(rows: AdminAuditRow[]): boolean {
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!r.hashValid || !r.linked) return false;
    const older = rows[i + 1];
    // A positioned event links to the event shown just below it: its predecessor in the chain, or for the first
    // positioned event, the newest older event (where the chain head was seeded).
    if (r.seq && older && r.prevHash !== older.hash) return false;
  }
  return true;
}
