begin;

-- New business from the customer portal (Plans): a policyholder picks a plan, gets a quote, answers the
-- declarations, pays and receives a policy. A proposal is the application before it becomes a policy. Additive only:
-- five new tables, two sequences and their guards; no existing table or row changes.
--
-- Rules the database enforces here, not only the server:
--   * statuses move only along the transitions in guard_proposal_status(), by the roles named there; acceptance and
--     referral are automation-only, and only an underwriter (a person) can accept a referral or decline;
--   * automation never declines: a declined decision needs a named underwriter and a written reason;
--   * quotes, decisions and status history are append-only; a payment attempt only moves initiated -> success or
--     failed (and success -> refunded), and its amount never changes.

create sequence if not exists insure.proposal_no_seq start 4001;
create sequence if not exists insure.sales_policy_no_seq start 30001;

create table insure.proposals (
  id uuid primary key default gen_random_uuid(),
  proposal_no text unique not null,
  party_id uuid not null references insure.parties(id),
  plan_code text not null,
  plan_name text not null,
  product_code text not null references insure.products(code),
  line text not null check (line in ('health', 'motor')),
  status text not null default 'quoted'
    check (status in ('quoted', 'accepted', 'referred', 'declined', 'payment_failed', 'paid', 'issued', 'cancelled')),
  status_reason text,
  status_changed_at timestamptz,
  details jsonb not null default '{}',
  options jsonb not null default '{}',
  declarations jsonb,
  declared_at timestamptz,
  consent jsonb,
  cis_acknowledged_at timestamptz,
  referral_reasons jsonb not null default '[]',
  loading_percent integer not null default 0 check (loading_percent between 0 and 100),
  decided_by uuid references insure.users(id),
  policy_id uuid unique references insure.policies(id),
  catalogue_ref text not null,
  created_by text not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  version integer not null default 1,
  check (status <> 'issued' or policy_id is not null),
  check (status in ('quoted', 'cancelled') or (declared_at is not null and cis_acknowledged_at is not null))
);
create index proposals_party on insure.proposals(party_id, created_at desc);
create index proposals_status on insure.proposals(status);

create table insure.proposal_status_history (
  id bigserial primary key,
  proposal_id uuid not null references insure.proposals(id),
  from_status text,
  to_status text not null,
  actor text not null,
  reason text,
  at timestamptz not null
);
create index proposal_status_history_proposal on insure.proposal_status_history(proposal_id, id);
create trigger proposal_status_history_append_only before update or delete on insure.proposal_status_history
  for each row execute function insure.forbid_change();

create function insure.guard_proposal_status() returns trigger language plpgsql set search_path = '' as $$
declare
  who text := insure.actor();
  allowed_roles text[];
  automation boolean;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'quoted' then raise exception using errcode = 'P0001', message = 'A proposal starts as quoted'; end if;
    new.status_changed_at := insure.at();
    return new;
  end if;
  if new.proposal_no is distinct from old.proposal_no or new.party_id is distinct from old.party_id
     or new.plan_code is distinct from old.plan_code or new.line is distinct from old.line or new.product_code is distinct from old.product_code then
    raise exception using errcode = 'P0001', message = 'A proposal''s number, customer and plan cannot change';
  end if;
  if old.status in ('issued', 'declined', 'cancelled') then
    raise exception using errcode = 'P0001', message = format('A %s proposal cannot change', old.status);
  end if;
  -- A loading or an underwriting decision is set only by an underwriter; the issued policy only by issuance.
  if (new.loading_percent is distinct from old.loading_percent or new.decided_by is distinct from old.decided_by)
     and not insure.actor_has_role(who, '{underwriter}') then
    raise exception using errcode = 'P0001', message = 'Only an underwriter can set a loading or decide a proposal';
  end if;
  if new.policy_id is distinct from old.policy_id and insure.is_user_actor(who) and not insure.actor_has_role(who, '{renewal_ops,underwriter}') then
    raise exception using errcode = 'P0001', message = 'Only issuance can link the policy';
  end if;
  if new.status is distinct from old.status then
    select t.roles, t.automation into allowed_roles, automation
      from (values
        ('quoted', 'accepted', '{}'::text[], true),
        ('quoted', 'referred', '{}'::text[], true),
        ('quoted', 'cancelled', '{policyholder}'::text[], true),
        ('accepted', 'quoted', '{policyholder}'::text[], true),
        ('accepted', 'paid', '{finance_officer}'::text[], true),
        ('accepted', 'payment_failed', '{finance_officer}'::text[], true),
        ('accepted', 'cancelled', '{policyholder}'::text[], true),
        ('payment_failed', 'paid', '{finance_officer}'::text[], true),
        ('payment_failed', 'quoted', '{policyholder}'::text[], true),
        ('payment_failed', 'cancelled', '{policyholder}'::text[], true),
        ('referred', 'accepted', '{underwriter}'::text[], false),
        ('referred', 'declined', '{underwriter}'::text[], false),
        ('referred', 'cancelled', '{policyholder}'::text[], true),
        ('paid', 'issued', '{renewal_ops,underwriter}'::text[], true)
      ) as t(from_status, to_status, roles, automation)
     where t.from_status = old.status and t.to_status = new.status;
    if not found then
      raise exception using errcode = 'P0001', message = format('Proposal cannot move from %s to %s', old.status, new.status);
    end if;
    if insure.is_user_actor(who) then
      if not insure.actor_has_role(who, allowed_roles) then
        raise exception using errcode = 'P0001', message = format('Actor lacks a role for proposal %s -> %s', old.status, new.status);
      end if;
    elsif not automation then
      raise exception using errcode = 'P0001', message = format('Automation may not move a proposal to %s', new.status);
    end if;
    new.status_changed_at := insure.at();
  end if;
  new.version := old.version + 1;
  new.updated_at := insure.at();
  return new;
end;
$$;
create trigger proposals_status_guard before insert or update on insure.proposals
  for each row execute function insure.guard_proposal_status();

-- The history row is written after the proposal row exists (its foreign key needs it).
create function insure.record_proposal_status() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into insure.proposal_status_history(proposal_id, from_status, to_status, actor, reason, at)
      values (new.id, case when tg_op = 'INSERT' then null else old.status end, new.status, insure.actor(), new.status_reason, insure.at());
  end if;
  return null;
end;
$$;
create trigger proposals_status_history after insert or update on insure.proposals
  for each row execute function insure.record_proposal_status();
create trigger proposals_no_delete before delete on insure.proposals
  for each row execute function insure.forbid_change();

-- Every price shown to the customer, versioned. The rule and configuration versions and the inputs are stored (rule 5).
create table insure.proposal_quotes (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references insure.proposals(id),
  version integer not null,
  options jsonb not null,
  lines jsonb not null,
  breakdown jsonb not null,
  premium_paise bigint not null check (premium_paise > 0),
  tax_rate_percent numeric(5, 2) not null,
  tax_paise bigint not null check (tax_paise >= 0),
  total_paise bigint not null,
  cover_paise bigint not null check (cover_paise > 0),
  ncb_percent integer not null default 0 check (ncb_percent in (0, 20, 25, 35, 45, 50)),
  loading_percent integer not null default 0 check (loading_percent between 0 and 100),
  rules_ref text not null,
  config_refs jsonb not null default '{}',
  inputs jsonb not null,
  created_by text not null,
  created_at timestamptz not null,
  expires_at timestamptz not null,
  unique (proposal_id, version),
  check (total_paise = premium_paise + tax_paise),
  check (expires_at > created_at)
);
create trigger proposal_quotes_append_only before update or delete on insure.proposal_quotes
  for each row execute function insure.forbid_change();

-- Acceptance decisions: the rule accepts or refers; only a named underwriter declines, with a reason.
create table insure.proposal_decisions (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity,
  proposal_id uuid not null references insure.proposals(id),
  outcome text not null check (outcome in ('accepted', 'referred', 'declined')),
  decided_by_rule text,
  decided_by_user uuid references insure.users(id),
  reasons jsonb not null default '[]',
  inputs jsonb not null default '{}',
  loading_percent integer not null default 0 check (loading_percent between 0 and 100),
  note text,
  quote_id uuid references insure.proposal_quotes(id),
  decided_at timestamptz not null,
  check ((decided_by_rule is null) <> (decided_by_user is null)),
  check (outcome <> 'declined' or decided_by_user is not null),
  check (outcome <> 'referred' or decided_by_rule is not null),
  check (decided_by_user is null or char_length(coalesce(note, '')) >= 20)
);
create index proposal_decisions_proposal on insure.proposal_decisions(proposal_id, seq);
create trigger proposal_decisions_append_only before update or delete on insure.proposal_decisions
  for each row execute function insure.forbid_change();

create function insure.guard_proposal_decision() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.decided_by_user is not null and not insure.actor_has_role(new.decided_by_user::text, '{underwriter}') then
    raise exception using errcode = 'P0001', message = 'Only an underwriter can decide a proposal';
  end if;
  return new;
end;
$$;
create trigger proposal_decisions_underwriter before insert on insure.proposal_decisions
  for each row execute function insure.guard_proposal_decision();

-- Every gateway attempt. Card data never reaches us: only the gateway's reference is kept.
create table insure.proposal_payments (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references insure.proposals(id),
  quote_id uuid not null references insure.proposal_quotes(id),
  receipt_no text unique not null,
  amount_paise bigint not null check (amount_paise > 0),
  method text not null check (method in ('upi', 'card', 'netbanking')),
  gateway_ref text,
  idempotency_key text unique not null,
  status text not null default 'initiated' check (status in ('initiated', 'success', 'failed', 'refunded')),
  failure_reason text,
  initiated_by text not null,
  initiated_at timestamptz not null,
  completed_at timestamptz
);
create index proposal_payments_proposal on insure.proposal_payments(proposal_id, initiated_at desc);

create function insure.guard_proposal_payment() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.proposal_id is distinct from old.proposal_id or new.quote_id is distinct from old.quote_id or new.receipt_no is distinct from old.receipt_no
     or new.amount_paise is distinct from old.amount_paise or new.method is distinct from old.method or new.idempotency_key is distinct from old.idempotency_key
     or new.initiated_by is distinct from old.initiated_by or new.initiated_at is distinct from old.initiated_at then
    raise exception using errcode = 'P0001', message = 'A payment attempt''s amount and references cannot change';
  end if;
  if new.status is distinct from old.status and not (
       (old.status = 'initiated' and new.status in ('success', 'failed')) or (old.status = 'success' and new.status = 'refunded')) then
    raise exception using errcode = 'P0001', message = format('Payment cannot move from %s to %s', old.status, new.status);
  end if;
  return new;
end;
$$;
create trigger proposal_payments_guard before update on insure.proposal_payments
  for each row execute function insure.guard_proposal_payment();
create trigger proposal_payments_no_delete before delete on insure.proposal_payments
  for each row execute function insure.forbid_change();

alter table insure.proposals enable row level security;
alter table insure.proposal_status_history enable row level security;
alter table insure.proposal_quotes enable row level security;
alter table insure.proposal_decisions enable row level security;
alter table insure.proposal_payments enable row level security;
revoke all on insure.proposals, insure.proposal_status_history, insure.proposal_quotes, insure.proposal_decisions, insure.proposal_payments
  from public, anon, authenticated;
revoke all on sequence insure.proposal_no_seq, insure.sales_policy_no_seq, insure.proposal_status_history_id_seq, insure.proposal_decisions_seq_seq
  from public, anon, authenticated;
revoke all on function insure.guard_proposal_status(), insure.record_proposal_status(), insure.guard_proposal_decision(), insure.guard_proposal_payment()
  from public, anon, authenticated;

commit;
