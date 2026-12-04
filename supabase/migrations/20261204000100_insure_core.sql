begin;

-- Insurance claims & renewal portal (docs/BUILD_GUIDE.md §4, requirements §9).
-- All business tables live in the private `insure` schema. The Next.js server is the only client.
-- Invariants that must hold even if application code is wrong are enforced here:
--   * statuses change only along the transition tables, by an actor holding an allowed role (§9.3, §9.4)
--   * money, decisions, consents, communications after send, status history and audit are append-only (§9.1)
--   * maker <> checker on every approval (§5.3)
--   * adverse decisions need a named human; rejections need a three-member committee (§6.13, §10)
--   * audit events are hash-chained (§12.2)

create schema if not exists insure;
revoke all on schema insure from public, anon, authenticated;

-- ---------------------------------------------------------------- settings and clock
create table insure.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
);
insert into insure.settings(key, value) values
  ('clock_offset_seconds', '0'),
  ('demo_mode', 'true'),
  ('failure_toggles', '{}'),
  ('catastrophe_mode', 'null');

create function insure.now() returns timestamptz language sql stable set search_path = '' as $$
  select now() + make_interval(secs => coalesce((select (s.value #>> '{}')::numeric from insure.settings s where s.key = 'clock_offset_seconds'), 0)::double precision)
$$;

create function insure.actor() returns text language sql stable set search_path = '' as $$
  select coalesce(nullif(current_setting('insure.actor', true), ''), 'system:unknown')
$$;

create function insure.at() returns timestamptz language sql stable set search_path = '' as $$
  select coalesce(nullif(current_setting('insure.at', true), '')::timestamptz, insure.now())
$$;

create function insure.is_user_actor(p text) returns boolean language sql immutable as $$
  select p ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
$$;

create function insure.forbid_change() returns trigger language plpgsql as $$
begin
  raise exception using errcode = 'P0001', message = format('%s is append-only', tg_table_name);
end;
$$;

-- ---------------------------------------------------------------- reference: products and partners
create table insure.products (
  code text primary key,
  line text not null check (line in ('health', 'motor')),
  name text not null,
  wording_version text not null,
  rules jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table insure.partners (
  id uuid primary key default gen_random_uuid(),
  partner_no text unique not null,
  type text not null check (type in ('hospital', 'garage', 'surveyor', 'investigator', 'tpa', 'agency')),
  name text not null,
  city text not null,
  region text not null,
  address text,
  lat numeric,
  lng numeric,
  phone_masked text,
  gstin text,
  registration_no text,
  empanelment_status text not null default 'active' check (empanelment_status in ('pipeline', 'active', 'suspended', 'delisted')),
  cashless_status text not null default 'live' check (cashless_status in ('live', 'suspended', 'not_applicable')),
  category text,
  details jsonb not null default '{}',
  risk_score integer not null default 20 check (risk_score between 0 and 100),
  scorecard jsonb not null default '{}',
  agreement_accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1
);

create table insure.partner_rate_cards (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references insure.partners(id),
  version integer not null,
  effective_from date not null,
  rates jsonb not null,
  state text not null default 'live' check (state in ('draft', 'pending_approval', 'live', 'retired')),
  prepared_by text not null,
  approved_by text,
  created_at timestamptz not null default now(),
  unique (partner_id, version),
  check (approved_by is null or approved_by <> prepared_by)
);

create table insure.announcements (
  id uuid primary key default gen_random_uuid(),
  audience text not null check (audience in ('all_partners', 'hospital', 'garage', 'surveyor', 'investigator', 'agency')),
  title text not null,
  body text not null,
  published_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- parties and users
create table insure.parties (
  id uuid primary key default gen_random_uuid(),
  party_no text unique not null,
  type text not null default 'person' check (type in ('person', 'org')),
  name text not null,
  dob date,
  gender text,
  mobile text,
  email text,
  address text,
  city text,
  state text,
  region text,
  language text not null default 'en' check (language in ('en', 'hi')),
  kyc_status text not null default 'verified' check (kyc_status in ('pending', 'verified', 'expired')),
  kyc_verified_at timestamptz,
  preferred_channel text not null default 'whatsapp' check (preferred_channel in ('whatsapp', 'sms', 'email', 'app', 'voice')),
  quiet_hours jsonb not null default '{"from":"21:00","to":"08:00"}',
  contact_changed_at timestamptz,
  marketing_opt_out boolean not null default false,
  persona text,
  created_at timestamptz not null default now(),
  created_by text not null default 'system:core-sync',
  channel text not null default 'core_sync',
  updated_at timestamptz not null default now(),
  updated_by text,
  version integer not null default 1
);

create table insure.users (
  id uuid primary key,
  email text unique not null,
  display_name text not null,
  title text,
  mobile text,
  kind text not null check (kind in ('customer', 'partner', 'staff', 'admin')),
  party_id uuid references insure.parties(id),
  partner_id uuid references insure.partners(id),
  lines text[] not null default '{health,motor}',
  regions text[] not null default '{}',
  authority_limit_paise bigint not null default 0 check (authority_limit_paise >= 0),
  language text not null default 'en',
  persona text unique,
  active boolean not null default true,
  mfa_enrolled boolean not null default true,
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  version integer not null default 1,
  check (kind <> 'partner' or partner_id is not null)
);

create table insure.role_assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references insure.users(id),
  role text not null check (role in (
    'policyholder', 'member_delegate', 'nominee', 'corporate_hr',
    'agent', 'hospital_desk', 'tpa', 'garage', 'surveyor', 'investigator',
    'contact_centre', 'claims_processor', 'senior_processor', 'medical_officer', 'motor_assessor', 'fraud_investigator',
    'claims_manager', 'review_committee', 'finance_officer', 'renewal_ops', 'retention_specialist', 'underwriter', 'grievance_officer',
    'rules_configurator', 'threshold_owner', 'template_admin', 'network_admin', 'model_owner', 'integration_admin',
    'security_admin', 'user_admin', 'compliance_auditor')),
  status text not null default 'active' check (status in ('pending_approval', 'active', 'revoked', 'expired')),
  granted_by text not null,
  approved_by text,
  granted_at timestamptz not null default now(),
  expires_at timestamptz,
  review_due_at timestamptz,
  unique (user_id, role),
  check (approved_by is null or approved_by <> granted_by)
);

create table insure.user_conflicts (
  user_id uuid not null references insure.users(id),
  party_id uuid not null references insure.parties(id),
  reason text not null,
  primary key (user_id, party_id)
);

create table insure.delegations (
  id uuid primary key default gen_random_uuid(),
  grantor_party_id uuid not null references insure.parties(id),
  grantee_user_id uuid not null references insure.users(id),
  scope text[] not null default '{track_claims,upload_documents,renew}',
  granted_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  otp_verified boolean not null default true
);

create table insure.login_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references insure.users(id),
  device text not null,
  ip_hash text,
  method text not null,
  at timestamptz not null default now(),
  signed_out_at timestamptz
);

create table insure.otp_challenges (
  id uuid primary key default gen_random_uuid(),
  mobile text not null,
  purpose text not null check (purpose in ('login', 'assisted_consent', 'payee_change', 'contact_change', 'delegation', 'renewal_link')),
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  consumed_at timestamptz,
  context jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table insure.break_glass (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references insure.users(id),
  reason text not null check (char_length(reason) >= 10),
  scope text not null,
  granted_at timestamptz not null,
  expires_at timestamptz not null,
  reviewed_by text,
  reviewed_at timestamptz,
  review_note text,
  check (reviewed_by is null or reviewed_by <> user_id::text)
);

create table insure.access_reviews (
  id uuid primary key default gen_random_uuid(),
  campaign text not null,
  user_id uuid not null references insure.users(id),
  role text not null,
  reviewer_id uuid references insure.users(id),
  due_at timestamptz not null,
  decision text check (decision in ('confirm', 'revoke')),
  decided_at timestamptz,
  note text,
  check (reviewer_id is null or reviewer_id <> user_id)
);

-- ---------------------------------------------------------------- policies
create table insure.policies (
  id uuid primary key default gen_random_uuid(),
  policy_no text unique not null,
  party_id uuid not null references insure.parties(id),
  product_code text not null references insure.products(code),
  line text not null check (line in ('health', 'motor')),
  plan_name text not null,
  period_start date not null,
  period_end date not null,
  first_inception date not null,
  sum_insured_paise bigint not null check (sum_insured_paise > 0),
  cumulative_bonus_paise bigint not null default 0,
  ncb_percent integer not null default 0 check (ncb_percent in (0, 20, 25, 35, 45, 50)),
  premium_paise bigint not null,
  premium_mode text not null default 'annual' check (premium_mode in ('annual', 'half_yearly', 'quarterly', 'monthly')),
  status text not null default 'active' check (status in ('active', 'grace', 'lapsed', 'cancelled', 'expired', 'renewed', 'ported_out')),
  is_group boolean not null default false,
  group_name text,
  agent_user_id uuid references insure.users(id),
  wording_version text not null,
  add_ons text[] not null default '{}',
  deductible_paise bigint not null default 0,
  copay_percent integer not null default 0,
  risk jsonb not null default '{}',
  previous_policy_id uuid references insure.policies(id),
  e_card_no text,
  cis_acknowledged_at timestamptz,
  financier text,
  issued_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  version integer not null default 1,
  check (period_end > period_start)
);
create index policies_party on insure.policies(party_id);
create index policies_agent on insure.policies(agent_user_id);

create table insure.insured_members (
  id uuid primary key default gen_random_uuid(),
  policy_id uuid not null references insure.policies(id),
  member_no text not null,
  name text not null,
  relation text not null,
  dob date not null,
  gender text,
  covered_since date not null,
  pre_existing text[] not null default '{}',
  active boolean not null default true,
  e_card_no text,
  unique (policy_id, member_no)
);

create table insure.nominees (
  id uuid primary key default gen_random_uuid(),
  policy_id uuid not null references insure.policies(id),
  name text not null,
  relation text not null,
  share_percent integer not null default 100,
  user_id uuid references insure.users(id),
  entitlement_status text not null default 'not_triggered' check (entitlement_status in ('not_triggered', 'pending_verification', 'verified')),
  created_at timestamptz not null default now()
);

create table insure.disclosures (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references insure.insured_members(id),
  condition text not null,
  diagnosed_on date,
  declared_at timestamptz not null default now(),
  declared_by text not null,
  status text not null default 'pending_review' check (status in ('pending_review', 'accepted', 'accepted_with_waiting', 'referred')),
  waiting_until date,
  note text
);

-- ---------------------------------------------------------------- catastrophe
create table insure.catastrophe_events (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  perils text[] not null,
  regions text[] not null,
  declared_at timestamptz not null,
  declared_by text not null,
  ends_at timestamptz,
  active boolean not null default true,
  relaxations jsonb not null default '{}'
);

-- ---------------------------------------------------------------- claims
create sequence insure.claim_no_seq start 104201;

create table insure.claims (
  id uuid primary key default gen_random_uuid(),
  claim_no text unique,
  policy_id uuid not null references insure.policies(id),
  member_id uuid references insure.insured_members(id),
  line text not null check (line in ('health', 'motor')),
  claim_type text not null check (claim_type in ('cashless', 'reimbursement', 'own_damage', 'theft', 'third_party', 'death')),
  status text not null default 'draft',
  status_reason text,
  status_changed_at timestamptz,
  status_changed_by text,
  lane text check (lane in ('fast', 'standard', 'complex', 'suspicious')),
  lane_reasons jsonb not null default '[]',
  lane_set_by text,
  incident_at timestamptz,
  reported_at timestamptz,
  place text,
  lat numeric,
  lng numeric,
  description text,
  cause text,
  channel text not null default 'app' check (channel in ('app', 'web', 'whatsapp', 'call_centre', 'branch', 'agent', 'hospital', 'garage', 'third_party')),
  filed_by uuid references insure.users(id),
  assisted_consent_otp uuid references insure.otp_challenges(id),
  emergency boolean not null default false,
  catastrophe_event_id uuid references insure.catastrophe_events(id),
  late_intimation_reason text,
  hospital_id uuid references insure.partners(id),
  garage_id uuid references insure.partners(id),
  surveyor_id uuid references insure.partners(id),
  investigator_id uuid references insure.partners(id),
  assigned_to uuid references insure.users(id),
  processed_by uuid references insure.users(id),
  registered_by text,
  claimed_paise bigint check (claimed_paise is null or claimed_paise >= 0),
  draft_data jsonb not null default '{}',
  -- regulatory/promise clock for the current stage
  sla_code text,
  sla_started_at timestamptz,
  sla_due_at timestamptz,
  sla_paused_at timestamptz,
  sla_pause_reason text,
  sla_paused_seconds integer not null default 0,
  fraud_score integer,
  fraud_band text check (fraud_band in ('low', 'medium', 'high')),
  fraud_reasons jsonb not null default '[]',
  priority_flag boolean not null default false,
  priority_reason text,
  repair_stage text check (repair_stage in ('awaiting_estimate', 'estimate_submitted', 'authorised', 'in_repair', 'ready', 'delivered')),
  ready_date date,
  delivery_confirmed_at timestamptz,
  linked_claim_id uuid references insure.claims(id),
  duplicate_of uuid references insure.claims(id),
  satisfaction integer check (satisfaction between 1 and 5),
  satisfaction_comment text,
  stp_audit_sampled boolean not null default false,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  created_by text not null,
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  check (status in ('draft', 'registered', 'documents_pending', 'under_validation', 'under_assessment', 'under_investigation',
    'rejection_recommended', 'approved', 'partly_approved', 'payment_in_progress', 'payment_failed', 'paid', 'rejected',
    'under_appeal', 'closed', 'closed_awaiting_documents', 'withdrawn', 'reopened')),
  check (status = 'draft' or claim_no is not null)
);
create index claims_policy on insure.claims(policy_id);
create index claims_status on insure.claims(status, sla_due_at);
create index claims_assigned on insure.claims(assigned_to);
create index claims_hospital on insure.claims(hospital_id);
create index claims_garage on insure.claims(garage_id);

create table insure.claim_transitions (
  from_status text not null,
  to_status text not null,
  roles text[] not null,
  automation_allowed boolean not null default false,
  primary key (from_status, to_status),
  check (not (automation_allowed and to_status in ('rejected', 'partly_approved', 'rejection_recommended')))
);

insert into insure.claim_transitions(from_status, to_status, roles, automation_allowed) values
  ('draft', 'registered', '{policyholder,member_delegate,nominee,corporate_hr,contact_centre,agent,hospital_desk,tpa,garage,claims_processor}', true),
  ('registered', 'documents_pending', '{claims_processor,senior_processor}', true),
  ('registered', 'under_validation', '{claims_processor,senior_processor}', true),
  ('documents_pending', 'under_validation', '{claims_processor,senior_processor}', true),
  ('documents_pending', 'closed_awaiting_documents', '{claims_processor,senior_processor,claims_manager}', true),
  ('under_validation', 'under_assessment', '{claims_processor,senior_processor,medical_officer,motor_assessor}', true),
  ('under_validation', 'documents_pending', '{claims_processor,senior_processor}', true),
  ('under_validation', 'approved', '{claims_processor,senior_processor,claims_manager}', true),
  ('under_assessment', 'approved', '{claims_processor,senior_processor,claims_manager,review_committee,medical_officer,motor_assessor}', true),
  ('under_assessment', 'documents_pending', '{claims_processor,senior_processor,medical_officer,motor_assessor}', true),
  ('under_assessment', 'partly_approved', '{review_committee}', false),
  ('under_assessment', 'rejection_recommended', '{claims_processor,senior_processor,medical_officer,motor_assessor,claims_manager}', false),
  ('under_assessment', 'under_investigation', '{fraud_investigator,claims_manager,claims_processor,senior_processor}', true),
  ('under_validation', 'under_investigation', '{fraud_investigator,claims_manager}', true),
  ('under_investigation', 'under_assessment', '{fraud_investigator,claims_manager}', false),
  ('rejection_recommended', 'rejected', '{review_committee}', false),
  ('rejection_recommended', 'partly_approved', '{review_committee}', false),
  ('rejection_recommended', 'under_assessment', '{review_committee,claims_manager}', false),
  ('approved', 'payment_in_progress', '{finance_officer}', true),
  ('partly_approved', 'payment_in_progress', '{finance_officer}', true),
  ('payment_in_progress', 'paid', '{finance_officer}', true),
  ('payment_in_progress', 'payment_failed', '{finance_officer}', true),
  ('payment_failed', 'payment_in_progress', '{finance_officer}', true),
  ('paid', 'closed', '{claims_processor,senior_processor,claims_manager}', true),
  ('rejected', 'under_appeal', '{policyholder,member_delegate,nominee,claims_manager,grievance_officer}', false),
  ('rejected', 'closed', '{claims_manager}', true),
  ('under_appeal', 'approved', '{senior_processor,claims_manager,review_committee}', false),
  ('under_appeal', 'partly_approved', '{review_committee}', false),
  ('under_appeal', 'rejected', '{review_committee}', false),
  ('closed', 'reopened', '{claims_manager,review_committee}', false),
  ('closed_awaiting_documents', 'reopened', '{claims_processor,senior_processor,claims_manager}', true),
  ('withdrawn', 'reopened', '{claims_manager,review_committee}', false),
  ('reopened', 'under_validation', '{claims_processor,senior_processor,claims_manager}', true),
  ('registered', 'withdrawn', '{policyholder,member_delegate,nominee,contact_centre}', false),
  ('documents_pending', 'withdrawn', '{policyholder,member_delegate,nominee,contact_centre}', false),
  ('under_validation', 'withdrawn', '{policyholder,member_delegate,nominee,contact_centre}', false),
  ('under_assessment', 'withdrawn', '{policyholder,member_delegate,nominee,contact_centre}', false);

create table insure.claim_status_history (
  id bigserial primary key,
  claim_id uuid not null references insure.claims(id),
  from_status text,
  to_status text not null,
  actor text not null,
  reason text,
  at timestamptz not null
);
create index claim_status_history_claim on insure.claim_status_history(claim_id, id);

create function insure.actor_has_role(p_actor text, p_roles text[]) returns boolean language sql stable set search_path = '' as $$
  select insure.is_user_actor(p_actor) and exists (
    select 1 from insure.role_assignments r join insure.users u on u.id = r.user_id
    where r.user_id = p_actor::uuid and r.status = 'active' and u.active and r.role = any(p_roles)
      and (r.expires_at is null or r.expires_at > insure.at())
  )
$$;

create function insure.guard_claim_status() returns trigger language plpgsql set search_path = '' as $$
declare
  rule insure.claim_transitions;
  who text := insure.actor();
begin
  if tg_op = 'INSERT' then
    if new.status not in ('draft', 'registered') then
      raise exception using errcode = 'P0001', message = 'A claim starts as draft or registered';
    end if;
    if new.status = 'registered' then
      insert into insure.claim_status_history(claim_id, from_status, to_status, actor, reason, at)
        values (new.id, null, 'registered', who, new.status_reason, insure.at());
    end if;
    return new;
  end if;
  if new.status is distinct from old.status then
    select * into rule from insure.claim_transitions t where t.from_status = old.status and t.to_status = new.status;
    if not found then
      raise exception using errcode = 'P0001', message = format('Claim cannot move from %s to %s', old.status, new.status);
    end if;
    if insure.is_user_actor(who) then
      if not insure.actor_has_role(who, rule.roles) then
        raise exception using errcode = 'P0001', message = format('Actor lacks a role for %s -> %s', old.status, new.status);
      end if;
    elsif not rule.automation_allowed then
      raise exception using errcode = 'P0001', message = format('Automation may not move a claim to %s', new.status);
    end if;
    new.status_changed_at := insure.at();
    new.status_changed_by := who;
    new.version := old.version + 1;
    new.updated_at := insure.at();
    if new.status in ('closed', 'closed_awaiting_documents', 'withdrawn') then new.closed_at := insure.at(); end if;
    if new.status = 'reopened' then new.closed_at := null; end if;
    insert into insure.claim_status_history(claim_id, from_status, to_status, actor, reason, at)
      values (new.id, old.status, new.status, who, new.status_reason, insure.at());
  end if;
  return new;
end;
$$;
create trigger claims_status_guard before insert or update on insure.claims for each row execute function insure.guard_claim_status();
create trigger claim_status_history_append_only before update or delete on insure.claim_status_history for each row execute function insure.forbid_change();

create function insure.guard_claim_delete() returns trigger language plpgsql as $$
begin
  if old.status <> 'draft' then
    raise exception using errcode = 'P0001', message = 'Only unsent drafts can be deleted; void or withdraw instead';
  end if;
  return old;
end;
$$;
create trigger claims_delete_guard before delete on insure.claims for each row execute function insure.guard_claim_delete();

-- ---------------------------------------------------------------- documents and queries
create table insure.document_blobs (
  sha256 text primary key,
  bytes bytea not null,
  mime text not null,
  size_bytes integer not null check (size_bytes between 1 and 6000000),
  created_at timestamptz not null default now()
);

create table insure.claim_documents (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references insure.claims(id),
  checklist_code text not null,
  doc_type text not null,
  version integer not null,
  file_name text not null,
  mime text not null,
  size_bytes integer not null,
  sha256 text not null references insure.document_blobs(sha256),
  uploaded_by text not null,
  uploaded_at timestamptz not null,
  source text not null default 'upload' check (source in ('upload', 'camera', 'whatsapp', 'email', 'digilocker', 'hospital', 'garage', 'surveyor', 'investigator', 'insurer_on_file', 'abha')),
  trust text not null default 'standard' check (trust in ('live_capture', 'standard', 'gallery')),
  capture_meta jsonb not null default '{}',
  scan_result text not null default 'clean' check (scan_result in ('clean', 'infected', 'pending')),
  state text not null default 'received' check (state in ('received', 'readable', 'verified', 'unreadable', 'superseded', 'rejected_infected')),
  extraction jsonb not null default '{}',
  forensic_flags jsonb not null default '[]',
  perceptual_hash text,
  verified_by text,
  verified_at timestamptz,
  investigation_id uuid,
  unique (claim_id, checklist_code, version)
);
create index claim_documents_claim on insure.claim_documents(claim_id);
create index claim_documents_phash on insure.claim_documents(perceptual_hash);

create table insure.claim_queries (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references insure.claims(id),
  round integer not null,
  items jsonb not null,
  status text not null default 'pending_approval' check (status in ('pending_approval', 'open', 'answered', 'closed', 'cancelled')),
  raised_by text not null,
  approved_by text,
  raised_at timestamptz not null,
  sent_at timestamptz,
  deadline_at timestamptz,
  answered_at timestamptz,
  reminders_sent integer[] not null default '{}',
  addressed_to text not null default 'customer' check (addressed_to in ('customer', 'hospital', 'garage')),
  quality_defect boolean not null default false,
  unique (claim_id, round),
  check (round = 1 or approved_by is not null or status in ('pending_approval', 'cancelled')),
  check (approved_by is null or approved_by <> raised_by)
);

create table insure.query_messages (
  id uuid primary key default gen_random_uuid(),
  query_id uuid not null references insure.claim_queries(id),
  author text not null,
  author_label text not null,
  body text not null,
  document_id uuid references insure.claim_documents(id),
  at timestamptz not null
);

-- ---------------------------------------------------------------- coverage, assessments, decisions
create table insure.coverage_sheets (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references insure.claims(id),
  version integer not null,
  rules_version text not null,
  results jsonb not null,
  summary jsonb not null default '{}',
  created_by text not null,
  created_at timestamptz not null,
  unique (claim_id, version)
);
create trigger coverage_sheets_append_only before update or delete on insure.coverage_sheets for each row execute function insure.forbid_change();

create table insure.assessments (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references insure.claims(id),
  version integer not null,
  kind text not null check (kind in ('ai_estimate', 'garage_estimate', 'garage_supplementary', 'surveyor', 'assessor', 'bill', 'settlement')),
  author text not null,
  author_label text not null,
  status text not null default 'submitted' check (status in ('draft', 'submitted', 'superseded', 'accepted')),
  total_claimed_paise bigint not null default 0,
  total_payable_paise bigint not null default 0,
  meta jsonb not null default '{}',
  created_at timestamptz not null,
  unique (claim_id, version)
);

create table insure.assessment_lines (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references insure.assessments(id),
  line_no integer not null,
  category text not null,
  description text not null,
  part_material text,
  action text,
  quantity numeric not null default 1,
  claimed_paise bigint not null check (claimed_paise >= 0),
  payable_paise bigint not null check (payable_paise >= 0),
  deduction_paise bigint generated always as (claimed_paise - payable_paise) stored,
  reason_code text,
  clause text,
  explanation text,
  confidence numeric,
  review_state text not null default 'auto' check (review_state in ('auto', 'flagged', 'confirmed', 'edited')),
  compare_paise bigint,
  unique (assessment_id, line_no),
  check (payable_paise <= claimed_paise),
  check (payable_paise = claimed_paise or reason_code is not null)
);

create table insure.decisions (
  id uuid primary key default gen_random_uuid(),
  decision_no text unique not null,
  claim_id uuid references insure.claims(id),
  subject text not null default 'claim' check (subject in ('claim', 'preauth', 'enhancement', 'discharge', 'appeal', 'repair_authorisation', 'total_loss', 'dispute', 'underwriting')),
  outcome text not null check (outcome in ('approved', 'partly_approved', 'rejected', 'recommend_reject', 'returned', 'upheld', 'overturned', 'authorised', 'referred')),
  amount_paise bigint not null default 0,
  claimed_paise bigint not null default 0,
  reasons jsonb not null default '[]',
  rationale text,
  decided_by_user uuid references insure.users(id),
  decided_by_rule text,
  authority_level text,
  committee_members uuid[] not null default '{}',
  minutes text,
  ai_recommendation jsonb,
  config_versions jsonb not null default '{}',
  assessment_id uuid references insure.assessments(id),
  supersedes uuid references insure.decisions(id),
  record_ref text,
  decided_at timestamptz not null,
  check ((decided_by_user is null) <> (decided_by_rule is null)),
  check (outcome not in ('partly_approved', 'rejected', 'recommend_reject', 'upheld') or decided_by_user is not null),
  check (outcome <> 'rejected' or (cardinality(committee_members) >= 3 and minutes is not null and char_length(minutes) >= 20)),
  check (decided_by_user is null or rationale is not null)
);
create trigger decisions_append_only before update or delete on insure.decisions for each row execute function insure.forbid_change();

create function insure.guard_decision_authority() returns trigger language plpgsql set search_path = '' as $$
declare
  limit_paise bigint;
  is_committee boolean;
begin
  if new.decided_by_user is null or new.outcome not in ('approved', 'authorised') then return new; end if;
  select u.authority_limit_paise into limit_paise from insure.users u where u.id = new.decided_by_user;
  is_committee := insure.actor_has_role(new.decided_by_user::text, '{review_committee}');
  if not is_committee and coalesce(limit_paise, 0) < new.amount_paise then
    raise exception using errcode = 'P0001', message = 'Approval exceeds the approver''s authority limit';
  end if;
  return new;
end;
$$;
create trigger decisions_authority before insert on insure.decisions for each row execute function insure.guard_decision_authority();

create table insure.recommendations (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references insure.claims(id),
  kind text not null check (kind in ('reject', 'reduce', 'approve_above_limit', 'reopen', 'ex_gratia', 'total_loss')),
  amount_paise bigint not null default 0,
  clause text,
  reason_code text,
  evidence jsonb not null default '[]',
  rationale text not null,
  recommended_by uuid not null references insure.users(id),
  recommended_at timestamptz not null,
  manager_id uuid references insure.users(id),
  manager_note text,
  manager_reviewed_at timestamptz,
  status text not null default 'pending_manager' check (status in ('pending_manager', 'pending_committee', 'decided', 'returned')),
  decision_id uuid references insure.decisions(id),
  check (manager_id is null or manager_id <> recommended_by)
);

-- ---------------------------------------------------------------- cashless health
create sequence insure.preauth_no_seq start 5101;
create table insure.preauth_requests (
  id uuid primary key default gen_random_uuid(),
  request_no text unique not null,
  claim_id uuid not null references insure.claims(id),
  hospital_id uuid not null references insure.partners(id),
  kind text not null check (kind in ('initial', 'enhancement', 'discharge')),
  diagnosis text not null,
  diagnosis_code text,
  procedure_code text,
  procedure_name text,
  treatment_plan text,
  room_category text,
  expected_days integer,
  estimate_paise bigint not null check (estimate_paise > 0),
  package_paise bigint,
  status text not null default 'requested' check (status in ('requested', 'approved', 'referred', 'queried', 'denial_recommended', 'withdrawn')),
  approved_paise bigint,
  customer_share_paise bigint,
  decision_id uuid references insure.decisions(id),
  requested_by text not null,
  requested_at timestamptz not null,
  due_at timestamptz not null,
  escalate_at timestamptz not null,
  escalated boolean not null default false,
  decided_at timestamptz,
  breach_cost_paise bigint not null default 0,
  reasons jsonb not null default '[]',
  note text
);
create index preauth_hospital on insure.preauth_requests(hospital_id, status);

-- ---------------------------------------------------------------- surveys and investigations
create table insure.surveys (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references insure.claims(id),
  surveyor_id uuid not null references insure.partners(id),
  allocated_at timestamptz not null,
  allocation_due_at timestamptz,
  status text not null default 'offered' check (status in ('offered', 'accepted', 'declined', 'inspection_scheduled', 'reported', 'withdrawn')),
  conflict_declared boolean,
  conflict_note text,
  accepted_at timestamptz,
  inspection_at timestamptz,
  inspection_mode text check (inspection_mode in ('in_person', 'video')),
  report_due_at timestamptz,
  reported_at timestamptz,
  decision_due_at timestamptz,
  assessed_paise bigint,
  report jsonb not null default '{}'
);

create sequence insure.investigation_no_seq start 3301;
create table insure.fraud_alerts (
  id uuid primary key default gen_random_uuid(),
  alert_no text unique not null,
  claim_id uuid not null references insure.claims(id),
  score integer not null check (score between 0 and 100),
  band text not null check (band in ('low', 'medium', 'high')),
  layers text[] not null,
  reasons jsonb not null,
  evidence jsonb not null default '{}',
  model_ref text not null,
  status text not null default 'open' check (status in ('open', 'accepted', 'dismissed', 'case_opened')),
  disposition text,
  disposition_reason text,
  dispositioned_by uuid references insure.users(id),
  dispositioned_at timestamptz,
  raised_at timestamptz not null,
  check (status = 'open' or (disposition_reason is not null and dispositioned_by is not null))
);

create table insure.investigations (
  id uuid primary key default gen_random_uuid(),
  case_no text unique not null,
  alert_id uuid references insure.fraud_alerts(id),
  claim_id uuid not null references insure.claims(id),
  investigator_id uuid not null references insure.users(id),
  field_partner_id uuid references insure.partners(id),
  brief text not null,
  tasks jsonb not null default '[]',
  findings jsonb not null default '[]',
  costs_paise bigint not null default 0,
  opened_at timestamptz not null,
  deadline_at timestamptz not null,
  extension_count integer not null default 0,
  outcome text check (outcome in ('genuine', 'suspected', 'proven')),
  fraud_category text check (fraud_category in ('internal', 'distribution', 'policyholder', 'external', 'affinity', 'cyber')),
  outcome_note text,
  outcome_by uuid references insure.users(id),
  outcome_approved_by uuid references insure.users(id),
  closed_at timestamptz,
  check (outcome_approved_by is null or outcome_approved_by <> outcome_by)
);

-- ---------------------------------------------------------------- money: ledger, payees, payments
create table insure.ledger_entries (
  id bigserial primary key,
  txn_id uuid not null,
  claim_id uuid references insure.claims(id),
  policy_id uuid references insure.policies(id),
  account text not null check (account in ('reserve', 'payable', 'paid', 'recovery', 'interest', 'premium', 'refund', 'breach_cost')),
  amount_paise bigint not null,
  currency text not null default 'INR' check (currency = 'INR'),
  reason text not null,
  posted_by text not null,
  posted_at timestamptz not null,
  check (claim_id is not null or policy_id is not null)
);
create index ledger_claim on insure.ledger_entries(claim_id);
create trigger ledger_append_only before update or delete on insure.ledger_entries for each row execute function insure.forbid_change();

create table insure.payee_accounts (
  id uuid primary key default gen_random_uuid(),
  owner_party_id uuid references insure.parties(id),
  owner_partner_id uuid references insure.partners(id),
  holder_name text not null,
  bank_name text not null,
  ifsc text not null,
  account_last4 text not null,
  account_fingerprint text not null,
  name_match_score integer,
  penny_drop_ref text,
  verified_at timestamptz,
  cooling_off_until timestamptz,
  status text not null default 'pending_verification' check (status in ('pending_verification', 'pending_approval', 'active', 'rejected', 'deactivated')),
  prepared_by text not null,
  approved_by text,
  created_at timestamptz not null,
  deactivated_at timestamptz,
  check ((owner_party_id is null) <> (owner_partner_id is null)),
  check (approved_by is null or approved_by <> prepared_by)
);

create sequence insure.batch_no_seq start 701;
create table insure.payment_batches (
  id uuid primary key default gen_random_uuid(),
  batch_no text unique not null,
  prepared_by text not null,
  prepared_at timestamptz not null,
  released_by uuid references insure.users(id),
  released_at timestamptz,
  status text not null default 'prepared' check (status in ('prepared', 'released', 'blocked')),
  note text,
  check (released_by is null or released_by::text <> prepared_by)
);

create sequence insure.payment_no_seq start 88101;
create table insure.payments (
  id uuid primary key default gen_random_uuid(),
  payment_no text unique not null,
  claim_id uuid references insure.claims(id),
  policy_id uuid references insure.policies(id),
  purpose text not null check (purpose in ('claim_settlement', 'interest', 'refund', 'ombudsman_award', 'premium_refund')),
  payee_account_id uuid not null references insure.payee_accounts(id),
  payee_label text not null,
  amount_paise bigint not null check (amount_paise > 0),
  interest_paise bigint not null default 0,
  rail text not null default 'imps' check (rail in ('imps', 'neft', 'upi', 'rtgs')),
  instruction_id text unique not null,
  attempt integer not null default 1,
  batch_id uuid references insure.payment_batches(id),
  status text not null default 'awaiting_release' check (status in ('awaiting_release', 'instructed', 'confirmed', 'failed', 'returned', 'unknown', 'reissued')),
  bank_ref text,
  failure_reason text,
  positive_pay_sent_at timestamptz,
  created_by text not null,
  created_at timestamptz not null,
  instructed_at timestamptz,
  settled_at timestamptz,
  reissue_of uuid references insure.payments(id),
  unique (claim_id, payee_account_id, amount_paise, attempt)
);

create table insure.recon_breaks (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid references insure.payments(id),
  kind text not null check (kind in ('bank_without_instruction', 'instruction_without_bank', 'amount_mismatch', 'duplicate_premium')),
  amount_paise bigint not null,
  opened_at timestamptz not null,
  owner_id uuid references insure.users(id),
  status text not null default 'open' check (status in ('open', 'resolved')),
  resolution text,
  resolved_at timestamptz
);

create table insure.disputes (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references insure.claims(id),
  line_id uuid references insure.assessment_lines(id),
  raised_by text not null,
  raised_by_kind text not null check (raised_by_kind in ('customer', 'hospital', 'garage')),
  reason text not null,
  raised_at timestamptz not null,
  due_at timestamptz not null,
  reviewer_id uuid references insure.users(id),
  status text not null default 'open' check (status in ('open', 'upheld', 'overturned', 'partly_overturned')),
  response text,
  revised_paise bigint,
  resolved_at timestamptz
);

-- ---------------------------------------------------------------- grievances and service requests
create sequence insure.grievance_no_seq start 2201;
create table insure.grievances (
  id uuid primary key default gen_random_uuid(),
  complaint_no text unique not null,
  party_id uuid not null references insure.parties(id),
  category text not null check (category in ('claim_delay', 'claim_rejection', 'deduction', 'renewal_premium', 'service', 'mis_selling', 'payment', 'privacy', 'other')),
  linked_ref text,
  channel text not null,
  description text not null,
  raised_at timestamptz not null,
  acknowledged_at timestamptz,
  info_requested_at timestamptz,
  due_at timestamptz not null,
  status text not null default 'open' check (status in ('open', 'acknowledged', 'investigating', 'awaiting_customer', 'resolved', 'closed', 'escalated')),
  level text not null default 'gro' check (level in ('gro', 'bima_bharosa', 'ombudsman')),
  assigned_to uuid references insure.users(id),
  decision_owner uuid references insure.users(id),
  resolution text,
  root_cause text,
  resolved_at timestamptz,
  created_by text not null,
  check (assigned_to is null or decision_owner is null or assigned_to <> decision_owner)
);

create sequence insure.service_request_no_seq start 6001;
create table insure.service_requests (
  id uuid primary key default gen_random_uuid(),
  request_no text unique not null,
  party_id uuid not null references insure.parties(id),
  policy_id uuid references insure.policies(id),
  kind text not null check (kind in ('port_out', 'port_in', 'cancellation', 'correction', 'contact_change', 'endorsement', 'nominee_change', 'reinstatement')),
  details jsonb not null default '{}',
  status text not null default 'open' check (status in ('open', 'in_progress', 'completed', 'rejected', 'withdrawn')),
  raised_at timestamptz not null,
  due_at timestamptz not null,
  completed_at timestamptz,
  created_by text not null
);

create table insure.third_party_reports (
  id uuid primary key default gen_random_uuid(),
  report_no text unique not null,
  reporter_name text not null,
  reporter_mobile_masked text not null,
  vehicle_no text not null,
  incident_at timestamptz not null,
  place text not null,
  description text not null,
  injury boolean not null default false,
  status text not null default 'received' check (status in ('received', 'linked', 'closed')),
  linked_claim_id uuid references insure.claims(id),
  received_at timestamptz not null
);

-- ---------------------------------------------------------------- renewals
create sequence insure.renewal_no_seq start 40101;
create table insure.renewals (
  id uuid primary key default gen_random_uuid(),
  renewal_no text unique not null,
  policy_id uuid not null references insure.policies(id),
  due_date date not null,
  status text not null default 'upcoming',
  status_reason text,
  status_changed_at timestamptz,
  propensity numeric,
  band text check (band in ('likely', 'uncertain', 'at_risk', 'very_high_risk')),
  top_reasons jsonb not null default '[]',
  scored_at timestamptz,
  model_ref text,
  value_tier text check (value_tier in ('high', 'low')),
  segment text,
  overlays text[] not null default '{}',
  risk_class text check (risk_class in ('red', 'amber', 'green')),
  risk_reasons jsonb not null default '[]',
  control_group boolean not null default false,
  nba_action text,
  nba_reason text,
  owner_id uuid references insure.users(id),
  journey_step text,
  journey_state jsonb not null default '{}',
  reminders_suppressed boolean not null default false,
  suppress_reason text,
  last_contact_outcome text,
  last_contact_at timestamptz,
  lost_reason text,
  new_policy_id uuid references insure.policies(id),
  created_at timestamptz not null,
  created_by text not null,
  version integer not null default 1,
  unique (policy_id, due_date),
  check (status in ('upcoming', 'notified', 'quote_viewed', 'in_progress', 'referred', 'declined', 'payment_pending', 'paid', 'payment_failed',
    'issued', 'grace', 'lapsed', 'reinstatement_in_progress', 'lost', 'ported_out', 'cancelled'))
);
create index renewals_owner on insure.renewals(owner_id);

create table insure.renewal_transitions (
  from_status text not null,
  to_status text not null,
  roles text[] not null,
  automation_allowed boolean not null default true,
  primary key (from_status, to_status)
);
insert into insure.renewal_transitions(from_status, to_status, roles, automation_allowed) values
  ('upcoming', 'notified', '{renewal_ops}', true),
  ('upcoming', 'in_progress', '{policyholder,member_delegate,agent,renewal_ops,retention_specialist,corporate_hr}', true),
  ('upcoming', 'quote_viewed', '{policyholder,member_delegate,corporate_hr}', true),
  ('notified', 'quote_viewed', '{policyholder,member_delegate,corporate_hr}', true),
  ('notified', 'in_progress', '{policyholder,member_delegate,agent,renewal_ops,retention_specialist,corporate_hr}', true),
  ('notified', 'grace', '{renewal_ops}', true),
  ('quote_viewed', 'in_progress', '{policyholder,member_delegate,agent,renewal_ops,retention_specialist,corporate_hr}', true),
  ('quote_viewed', 'grace', '{renewal_ops}', true),
  ('in_progress', 'referred', '{renewal_ops}', true),
  ('in_progress', 'payment_pending', '{policyholder,member_delegate,renewal_ops,corporate_hr}', true),
  ('in_progress', 'grace', '{renewal_ops}', true),
  ('referred', 'in_progress', '{underwriter}', false),
  ('referred', 'declined', '{underwriter}', false),
  ('payment_pending', 'paid', '{finance_officer}', true),
  ('payment_pending', 'payment_failed', '{finance_officer}', true),
  ('payment_failed', 'payment_pending', '{policyholder,member_delegate,renewal_ops,corporate_hr}', true),
  ('payment_failed', 'grace', '{renewal_ops}', true),
  ('paid', 'issued', '{renewal_ops}', true),
  ('grace', 'in_progress', '{policyholder,member_delegate,agent,renewal_ops,retention_specialist,corporate_hr}', true),
  ('grace', 'payment_pending', '{policyholder,member_delegate,renewal_ops,corporate_hr}', true),
  ('grace', 'lapsed', '{renewal_ops}', true),
  ('lapsed', 'reinstatement_in_progress', '{policyholder,renewal_ops,retention_specialist}', true),
  ('lapsed', 'lost', '{renewal_ops,retention_specialist}', true),
  ('reinstatement_in_progress', 'payment_pending', '{policyholder,renewal_ops,underwriter}', true),
  ('reinstatement_in_progress', 'paid', '{finance_officer}', true),
  ('reinstatement_in_progress', 'lost', '{renewal_ops,underwriter}', true),
  ('upcoming', 'ported_out', '{renewal_ops}', false),
  ('notified', 'ported_out', '{renewal_ops}', false),
  ('in_progress', 'cancelled', '{policyholder,renewal_ops}', false);

create table insure.renewal_status_history (
  id bigserial primary key,
  renewal_id uuid not null references insure.renewals(id),
  from_status text,
  to_status text not null,
  actor text not null,
  reason text,
  at timestamptz not null
);
create trigger renewal_status_history_append_only before update or delete on insure.renewal_status_history for each row execute function insure.forbid_change();

create function insure.guard_renewal_status() returns trigger language plpgsql set search_path = '' as $$
declare
  rule insure.renewal_transitions;
  who text := insure.actor();
begin
  if tg_op = 'INSERT' then
    if new.status <> 'upcoming' then raise exception using errcode = 'P0001', message = 'A renewal starts as upcoming'; end if;
    insert into insure.renewal_status_history(renewal_id, from_status, to_status, actor, reason, at) values (new.id, null, 'upcoming', who, new.status_reason, insure.at());
    return new;
  end if;
  if new.status is distinct from old.status then
    select * into rule from insure.renewal_transitions t where t.from_status = old.status and t.to_status = new.status;
    if not found then raise exception using errcode = 'P0001', message = format('Renewal cannot move from %s to %s', old.status, new.status); end if;
    if insure.is_user_actor(who) then
      if not insure.actor_has_role(who, rule.roles) then
        raise exception using errcode = 'P0001', message = format('Actor lacks a role for renewal %s -> %s', old.status, new.status);
      end if;
    elsif not rule.automation_allowed then
      raise exception using errcode = 'P0001', message = format('Automation may not move a renewal to %s', new.status);
    end if;
    new.status_changed_at := insure.at();
    new.version := old.version + 1;
    insert into insure.renewal_status_history(renewal_id, from_status, to_status, actor, reason, at) values (new.id, old.status, new.status, who, new.status_reason, insure.at());
  end if;
  return new;
end;
$$;
create trigger renewals_status_guard before insert or update on insure.renewals for each row execute function insure.guard_renewal_status();

create table insure.quotes (
  id uuid primary key default gen_random_uuid(),
  renewal_id uuid not null references insure.renewals(id),
  version integer not null,
  lines jsonb not null,
  options jsonb not null,
  last_year_paise bigint not null,
  premium_paise bigint not null,
  tax_paise bigint not null,
  total_paise bigint not null,
  senior_cap jsonb not null default '{}',
  referral_required boolean not null default false,
  referral_reasons jsonb not null default '[]',
  created_by text not null,
  created_at timestamptz not null,
  expires_at timestamptz not null,
  unique (renewal_id, version)
);
create trigger quotes_append_only before update or delete on insure.quotes for each row execute function insure.forbid_change();

create table insure.renewal_contacts (
  id uuid primary key default gen_random_uuid(),
  renewal_id uuid not null references insure.renewals(id),
  user_id uuid not null references insure.users(id),
  channel text not null check (channel in ('call', 'whatsapp', 'sms', 'email', 'visit')),
  outcome text not null check (outcome in ('paid', 'promised', 'call_back', 'price_objection', 'service_issue', 'moved_to_competitor', 'not_reachable', 'link_sent')),
  note text,
  callback_at timestamptz,
  at timestamptz not null
);

create table insure.underwriting_referrals (
  id uuid primary key default gen_random_uuid(),
  renewal_id uuid not null references insure.renewals(id),
  reasons jsonb not null,
  raised_at timestamptz not null,
  due_at timestamptz not null,
  status text not null default 'open' check (status in ('open', 'accepted', 'accepted_with_loading', 'declined')),
  loading_percent integer,
  decided_by uuid references insure.users(id),
  decided_at timestamptz,
  note text
);

create table insure.mandates (
  id uuid primary key default gen_random_uuid(),
  mandate_ref text unique not null,
  party_id uuid not null references insure.parties(id),
  policy_id uuid not null references insure.policies(id),
  rail text not null check (rail in ('upi_autopay', 'enach', 'card', 'bima_asba')),
  max_amount_paise bigint not null check (max_amount_paise > 0),
  status text not null default 'active' check (status in ('pending_authentication', 'active', 'paused', 'cancelled', 'needs_approval')),
  next_debit_at timestamptz,
  next_debit_paise bigint,
  pre_debit_notified_at timestamptz,
  consent_ref text not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  history jsonb not null default '[]'
);

create sequence insure.premium_payment_no_seq start 51001;
create table insure.premium_payments (
  id uuid primary key default gen_random_uuid(),
  receipt_no text unique not null,
  renewal_id uuid references insure.renewals(id),
  policy_id uuid not null references insure.policies(id),
  quote_id uuid references insure.quotes(id),
  amount_paise bigint not null check (amount_paise > 0),
  method text not null check (method in ('upi', 'card', 'netbanking', 'wallet', 'mandate', 'invoice', 'instalment')),
  gateway_ref text,
  idempotency_key text unique not null,
  status text not null default 'initiated' check (status in ('initiated', 'success', 'failed', 'refunded')),
  failure_reason text,
  initiated_by text not null,
  initiated_at timestamptz not null,
  completed_at timestamptz
);

create table insure.offers_applied (
  id uuid primary key default gen_random_uuid(),
  renewal_id uuid not null references insure.renewals(id),
  offer_code text not null,
  value_paise bigint not null,
  applied_by uuid not null references insure.users(id),
  guardrail jsonb not null,
  approved_by uuid references insure.users(id),
  at timestamptz not null,
  check (approved_by is null or approved_by <> applied_by)
);

create table insure.commission_entries (
  id uuid primary key default gen_random_uuid(),
  agent_user_id uuid not null references insure.users(id),
  policy_id uuid not null references insure.policies(id),
  premium_paise bigint not null,
  rate_percent numeric not null,
  amount_paise bigint not null,
  status text not null default 'accrued' check (status in ('accrued', 'paid')),
  at timestamptz not null
);

-- ---------------------------------------------------------------- claims-to-renewal
create table insure.c2r_signals (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references insure.parties(id),
  policy_id uuid references insure.policies(id),
  code text not null,
  effect text not null check (effect in ('strong_increase', 'increase', 'neutral', 'decrease')),
  weight integer not null,
  source_ref text,
  detail text,
  at timestamptz not null,
  active boolean not null default true
);
create index c2r_party on insure.c2r_signals(party_id);

create table insure.retention_cases (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references insure.parties(id),
  renewal_id uuid references insure.renewals(id),
  class text not null check (class in ('red', 'amber', 'green')),
  playbook text not null,
  owner_id uuid references insure.users(id),
  opened_at timestamptz not null,
  first_contact_due_at timestamptz not null,
  first_contact_at timestamptz,
  status text not null default 'open' check (status in ('open', 'in_progress', 'closed')),
  outcome text check (outcome in ('renewed', 'lapsed', 'ported_out', 'pending')),
  outcome_reason text,
  closed_at timestamptz,
  notes jsonb not null default '[]'
);

-- ---------------------------------------------------------------- tasks, communications, consent
create table insure.tasks (
  id uuid primary key default gen_random_uuid(),
  type text not null,
  title text not null,
  record_type text not null,
  record_id uuid,
  record_ref text,
  assignee_id uuid references insure.users(id),
  queue_role text,
  due_at timestamptz,
  priority integer not null default 3 check (priority between 1 and 5),
  status text not null default 'open' check (status in ('open', 'in_progress', 'done', 'cancelled')),
  created_by text not null,
  created_at timestamptz not null,
  completed_at timestamptz,
  payload jsonb not null default '{}'
);
create index tasks_assignee on insure.tasks(assignee_id, status);
create index tasks_queue on insure.tasks(queue_role, status);

create table insure.communications (
  id uuid primary key default gen_random_uuid(),
  party_id uuid references insure.parties(id),
  user_id uuid references insure.users(id),
  template_key text not null,
  template_version integer not null default 1,
  channel text not null check (channel in ('whatsapp', 'sms', 'email', 'app', 'voice', 'letter')),
  language text not null default 'en',
  subject text,
  body text not null,
  record_ref text,
  claim_id uuid references insure.claims(id),
  renewal_id uuid references insure.renewals(id),
  category text not null default 'service' check (category in ('service', 'transactional', 'renewal', 'marketing', 'statutory')),
  status text not null default 'sent' check (status in ('suppressed', 'queued', 'sent', 'delivered', 'read', 'failed')),
  suppressed_reason text,
  sent_at timestamptz not null,
  read_at timestamptz
);
create index communications_party on insure.communications(party_id, sent_at desc);

create function insure.guard_communication_update() returns trigger language plpgsql as $$
begin
  if old.body is distinct from new.body or old.subject is distinct from new.subject or old.channel is distinct from new.channel
     or old.party_id is distinct from new.party_id or old.sent_at is distinct from new.sent_at or old.template_key is distinct from new.template_key then
    raise exception using errcode = 'P0001', message = 'A sent communication cannot be changed';
  end if;
  return new;
end;
$$;
create trigger communications_immutable before update on insure.communications for each row execute function insure.guard_communication_update();
create trigger communications_no_delete before delete on insure.communications for each row execute function insure.forbid_change();

create table insure.consents (
  id bigserial primary key,
  party_id uuid not null references insure.parties(id),
  purpose text not null check (purpose in ('claims_service', 'renewal_reminders', 'marketing', 'health_records_pull', 'data_sharing_partners', 'whatsapp', 'voice_calls', 'auto_debit')),
  channel text,
  action text not null check (action in ('grant', 'withdraw')),
  source text not null,
  actor text not null,
  at timestamptz not null,
  artefact jsonb not null default '{}'
);
create trigger consents_append_only before update or delete on insure.consents for each row execute function insure.forbid_change();

-- ---------------------------------------------------------------- configuration and models
create table insure.config_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('rule_set', 'threshold', 'template', 'checklist', 'offer', 'sla', 'reason_codes', 'authority_matrix', 'feature_flag', 'branding', 'cadence')),
  key text not null,
  version integer not null,
  state text not null default 'draft' check (state in ('draft', 'tested', 'approved', 'scheduled', 'live', 'retired', 'rejected')),
  body jsonb not null,
  reason text not null,
  test_report jsonb,
  author text not null,
  approver text,
  third_eye text,
  emergency boolean not null default false,
  effective_from timestamptz,
  created_at timestamptz not null,
  approved_at timestamptz,
  live_at timestamptz,
  retired_at timestamptz,
  unique (kind, key, version),
  check (approver is null or approver <> author),
  check (not emergency or third_eye is not null or state not in ('scheduled', 'live'))
);
create unique index config_one_live on insure.config_items(kind, key) where state = 'live';

create function insure.guard_config_body() returns trigger language plpgsql as $$
begin
  if old.body is distinct from new.body and old.state <> 'draft' then
    raise exception using errcode = 'P0001', message = 'Only a draft version can be edited; create a new version';
  end if;
  return new;
end;
$$;
create trigger config_items_body_guard before update on insure.config_items for each row execute function insure.guard_config_body();

create table insure.kill_switches (
  decision_point text not null,
  scope text not null default 'all',
  active boolean not null default false,
  reason text,
  changed_by text,
  changed_at timestamptz,
  primary key (decision_point, scope)
);

create table insure.models (
  id uuid primary key default gen_random_uuid(),
  model_key text not null,
  version text not null,
  purpose text not null,
  owner_id uuid references insure.users(id),
  stage text not null check (stage in ('shadow', 'challenger', 'champion', 'retired')),
  training_data text not null,
  validation_report text,
  risk_tier text not null default 'medium',
  metrics jsonb not null default '{}',
  drift jsonb not null default '[]',
  fairness jsonb not null default '{}',
  shadow_comparison jsonb not null default '{}',
  decision_logging boolean not null default true,
  registered_at timestamptz not null,
  promoted_at timestamptz,
  unique (model_key, version),
  check (decision_logging),
  check (stage in ('shadow', 'retired') or validation_report is not null)
);

-- ---------------------------------------------------------------- audit, events, idempotency, assistant
create table insure.audit_events (
  id bigserial primary key,
  at timestamptz not null,
  actor text not null,
  actor_label text,
  action text not null,
  record_type text not null,
  record_ref text,
  reason text,
  detail jsonb not null default '{}',
  ip_hash text,
  device text,
  prev_hash text,
  hash text not null
);
create index audit_record on insure.audit_events(record_type, record_ref);
create index audit_actor on insure.audit_events(actor);

create function insure.chain_audit() returns trigger language plpgsql set search_path = '' as $$
declare
  previous text;
begin
  perform pg_advisory_xact_lock(hashtext('insure-audit-chain'));
  select a.hash into previous from insure.audit_events a order by a.id desc limit 1;
  new.prev_hash := previous;
  new.hash := encode(sha256(convert_to(coalesce(previous, 'genesis') || '|' || new.at::text || '|' || new.actor || '|' || new.action || '|'
    || new.record_type || '|' || coalesce(new.record_ref, '') || '|' || coalesce(new.reason, '') || '|' || new.detail::text, 'UTF8')), 'hex');
  return new;
end;
$$;
create trigger audit_chain before insert on insure.audit_events for each row execute function insure.chain_audit();
create trigger audit_append_only before update or delete on insure.audit_events for each row execute function insure.forbid_change();

create table insure.domain_events (
  id bigserial primary key,
  event_id uuid not null unique default gen_random_uuid(),
  type text not null,
  occurred_at timestamptz not null,
  actor text not null,
  record_ref text,
  claim_id uuid,
  renewal_id uuid,
  policy_id uuid,
  party_id uuid,
  partner_ids uuid[] not null default '{}',
  payload jsonb not null default '{}'
);
create index domain_events_claim on insure.domain_events(claim_id, id);
create index domain_events_party on insure.domain_events(party_id, id);
create trigger domain_events_append_only before update or delete on insure.domain_events for each row execute function insure.forbid_change();

create table insure.idempotency_receipts (
  key text not null,
  actor text not null,
  command text not null,
  request_hash text not null,
  response jsonb,
  created_at timestamptz not null default now(),
  primary key (actor, command, key)
);

create table insure.reveal_log (
  id bigserial primary key,
  user_id uuid not null references insure.users(id),
  record_type text not null,
  record_ref text not null,
  field text not null,
  reason text not null check (char_length(reason) >= 5),
  at timestamptz not null
);
create trigger reveal_log_append_only before update or delete on insure.reveal_log for each row execute function insure.forbid_change();

create table insure.assistant_messages (
  id bigserial primary key,
  conversation_id uuid not null,
  user_id uuid not null references insure.users(id),
  surface text not null check (surface in ('customer', 'staff')),
  role text not null check (role in ('user', 'assistant', 'agent')),
  content text not null,
  sources jsonb not null default '[]',
  claim_id uuid references insure.claims(id),
  handed_off boolean not null default false,
  engine text,
  at timestamptz not null
);
create index assistant_conversation on insure.assistant_messages(conversation_id, id);

-- Private schema: nothing is exposed to PostgREST roles.
alter table insure.settings enable row level security;
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'insure' loop
    execute format('alter table insure.%I enable row level security', t.tablename);
  end loop;
end $$;
revoke all on all tables in schema insure from public, anon, authenticated;
revoke all on all sequences in schema insure from public, anon, authenticated;
revoke all on all functions in schema insure from public, anon, authenticated;

commit;
