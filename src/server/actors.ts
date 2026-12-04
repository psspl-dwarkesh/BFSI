// Resolves a signed-in identity into an Actor with roles and attributes (§5.3 role plus attributes).
import type { Db } from './db.ts';
import { readDb } from './db.ts';
import type { Line, Role, UserActor } from './core/types.ts';

type ActorRow = {
  id: string; email: string; display_name: string; kind: UserActor['userKind']; lines: Line[]; regions: string[];
  authority_limit_paise: number; party_id: string | null; partner_id: string | null; partner_type: string | null; partner_name: string | null;
  persona: string | null; language: 'en' | 'hi'; roles: Role[] | null; conflicts: string[] | null; break_glass_until: string | null; active: boolean;
};

export async function loadActor(userId: string, db: Db = readDb()): Promise<UserActor | null> {
  const row = await db.maybe<ActorRow>(
    `select u.id, u.email, u.display_name, u.kind, u.lines, u.regions, u.authority_limit_paise, u.party_id, u.partner_id,
            pa.type as partner_type, pa.name as partner_name, u.persona, u.language, u.active,
            (select array_agg(r.role order by r.role) from insure.role_assignments r
              where r.user_id = u.id and r.status = 'active' and (r.expires_at is null or r.expires_at > insure.now())) as roles,
            (select array_agg(c.party_id) from insure.user_conflicts c where c.user_id = u.id) as conflicts,
            (select max(b.expires_at)::text from insure.break_glass b where b.user_id = u.id and b.expires_at > insure.now()) as break_glass_until
       from insure.users u left join insure.partners pa on pa.id = u.partner_id
      where u.id = $1`,
    [userId],
  );
  if (!row || !row.active) return null;
  return {
    kind: 'user',
    id: row.id,
    name: row.display_name,
    email: row.email,
    userKind: row.kind,
    roles: row.roles ?? [],
    lines: row.lines,
    regions: row.regions,
    authorityLimitPaise: row.authority_limit_paise,
    partyId: row.party_id,
    partnerId: row.partner_id,
    partnerType: row.partner_type,
    partnerName: row.partner_name,
    persona: row.persona,
    language: row.language === 'hi' ? 'hi' : 'en',
    conflicts: row.conflicts ?? [],
    breakGlassUntil: row.break_glass_until,
  };
}

export async function loadActorByPersona(persona: string, db: Db = readDb()): Promise<UserActor | null> {
  const row = await db.maybe<{ id: string }>('select id from insure.users where persona = $1', [persona]);
  return row ? loadActor(row.id, db) : null;
}
