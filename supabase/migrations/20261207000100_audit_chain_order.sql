begin;

-- The audit chain follows commit order, and its hash no longer depends on the session time zone.
--
-- Before: each event linked to the event with the highest id. Ids are drawn before the chain lock is taken, so an
-- event that committed after a higher id linked out of order, and the next event forked from that higher id. The
-- time was hashed as at::text, which renders in the session's time zone.
-- After: the chain head (position and hash of the last event written) lives in one row that is read and moved
-- under the same lock, every new event gets its position in seq, and the time is always hashed as UTC text. For a
-- UTC session that text is exactly what at::text gave, so the hashes of existing events still verify unchanged.

create table if not exists insure.audit_chain_head (
  singleton boolean primary key default true check (singleton),
  seq bigint not null,
  hash text
);
alter table insure.audit_chain_head enable row level security;
revoke all on insure.audit_chain_head from public, anon, authenticated;

alter table insure.audit_events add column if not exists seq bigint;
create unique index if not exists audit_events_seq on insure.audit_events(seq) where seq is not null;
create index if not exists audit_events_hash on insure.audit_events(hash);

insert into insure.audit_chain_head(singleton, seq, hash)
select true, coalesce(max(a.id), 0), (select b.hash from insure.audit_events b order by b.id desc limit 1)
  from insure.audit_events a
on conflict (singleton) do nothing;

create or replace function insure.chain_audit() returns trigger language plpgsql set search_path = '' as $$
declare
  head_seq bigint;
  head_hash text;
begin
  perform pg_advisory_xact_lock(hashtext('insure-audit-chain'));
  select h.seq, h.hash into head_seq, head_hash from insure.audit_chain_head h where h.singleton for update;
  if not found then
    -- After a reseed truncates the head: continue from the newest event on record.
    select coalesce(max(a.id), 0) into head_seq from insure.audit_events a;
    select b.hash into head_hash from insure.audit_events b order by b.id desc limit 1;
    insert into insure.audit_chain_head(singleton, seq, hash) values (true, head_seq, head_hash);
  end if;
  new.seq := head_seq + 1;
  new.prev_hash := head_hash;
  new.hash := encode(sha256(convert_to(coalesce(head_hash, 'genesis') || '|' || ((new.at at time zone 'UTC')::text || '+00') || '|' || new.actor || '|'
    || new.action || '|' || new.record_type || '|' || coalesce(new.record_ref, '') || '|' || coalesce(new.reason, '') || '|' || new.detail::text, 'UTF8')), 'hex');
  update insure.audit_chain_head set seq = new.seq, hash = new.hash where singleton;
  return new;
end;
$$;

commit;
