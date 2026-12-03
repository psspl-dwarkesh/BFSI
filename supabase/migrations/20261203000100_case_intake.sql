begin;

create schema casefile;
revoke all on schema casefile from public, anon, authenticated;

create table casefile.workspaces (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null check (slug ~ '^[a-z0-9][a-z0-9-]{0,62}$'),
  name text not null,
  next_case_number bigint not null default 1042
);

create table casefile.memberships (
  workspace_id uuid not null references casefile.workspaces(id),
  user_id uuid not null references auth.users(id),
  active boolean not null default true,
  primary key (workspace_id, user_id)
);

create table casefile.membership_roles (
  workspace_id uuid not null,
  user_id uuid not null,
  role text not null check (role in ('intake', 'analyst', 'approver', 'auditor', 'admin')),
  primary key (workspace_id, user_id, role),
  foreign key (workspace_id, user_id) references casefile.memberships(workspace_id, user_id)
);

create table casefile.cases (
  workspace_id uuid not null references casefile.workspaces(id),
  case_ref text not null,
  stage text not null default 'draft' check (stage in ('draft', 'review_ready', 'in_review')),
  version integer not null default 1 check (version > 0),
  applicant_name text check (char_length(applicant_name) between 2 and 120),
  product_code text not null default 'working_capital' check (product_code = 'working_capital'),
  amount_minor bigint check (amount_minor between 1 and 1000000000),
  currency text not null default 'INR' check (currency = 'INR'),
  purpose text check (char_length(purpose) between 10 and 1000),
  intake_user_id uuid not null,
  assigned_user_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  due_at timestamptz,
  primary key (workspace_id, case_ref),
  foreign key (workspace_id, intake_user_id) references casefile.memberships(workspace_id, user_id),
  foreign key (workspace_id, assigned_user_id) references casefile.memberships(workspace_id, user_id),
  check (stage = 'draft' or (applicant_name is not null and amount_minor is not null and purpose is not null)),
  check (
    (stage = 'draft' and due_at is null and assigned_user_id is not distinct from intake_user_id)
    or (stage = 'review_ready' and due_at is not null and assigned_user_id is null)
    or (stage = 'in_review' and due_at is not null and assigned_user_id is not null)
  )
);

create index cases_queue_order on casefile.cases(workspace_id, updated_at desc, case_ref desc);
create index cases_stage_order on casefile.cases(workspace_id, stage, updated_at desc, case_ref desc);

create table casefile.case_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  case_ref text not null,
  actor_id uuid not null,
  command text not null,
  previous_stage text,
  stage text not null,
  version integer not null,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, case_ref) references casefile.cases(workspace_id, case_ref),
  foreign key (workspace_id, actor_id) references casefile.memberships(workspace_id, user_id),
  unique (workspace_id, case_ref, version)
);

create table casefile.command_receipts (
  workspace_id uuid not null,
  actor_id uuid not null,
  command text not null,
  retry_key text not null,
  request_hash bytea not null,
  response jsonb,
  created_at timestamptz not null default now(),
  primary key (workspace_id, actor_id, command, retry_key),
  foreign key (workspace_id, actor_id) references casefile.memberships(workspace_id, user_id)
);

alter table casefile.workspaces enable row level security;
alter table casefile.memberships enable row level security;
alter table casefile.membership_roles enable row level security;
alter table casefile.cases enable row level security;
alter table casefile.case_events enable row level security;
alter table casefile.command_receipts enable row level security;
revoke all on all tables in schema casefile from public, anon, authenticated;

create function casefile.auth_workspace(p_slug text, p_roles text[])
returns uuid language plpgsql stable security invoker set search_path = '' as $$
declare
  workspace uuid;
begin
  select w.id into workspace
  from casefile.workspaces w
  join casefile.memberships m on m.workspace_id = w.id
  join casefile.membership_roles r using (workspace_id, user_id)
  where w.slug = p_slug and m.user_id = auth.uid() and m.active and r.role = any(p_roles)
  limit 1;
  if workspace is null then
    raise exception using errcode = 'PT404', message = 'Workspace or case not found';
  end if;
  return workspace;
end;
$$;

create function casefile.summary(p_case casefile.cases)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'caseRef', p_case.case_ref, 'applicantName', p_case.applicant_name,
    'amountMinor', p_case.amount_minor::text, 'currency', p_case.currency,
    'stage', p_case.stage, 'version', p_case.version, 'updatedAt', p_case.updated_at,
    'dueAt', p_case.due_at
  );
$$;

create function public.casefile_list_cases(
  p_slug text, p_limit integer, p_stage text, p_after_time timestamptz, p_after_ref text
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  workspace uuid := casefile.auth_workspace(p_slug, array['intake','analyst','approver']);
begin
  if p_limit is null or p_limit not between 1 and 101
    or (p_after_time is null) <> (p_after_ref is null)
    or (p_stage is not null and p_stage not in ('draft', 'review_ready', 'in_review')) then
    raise exception using errcode = 'PT422', message = 'Invalid queue filters';
  end if;
  return (
    select coalesce(jsonb_agg(casefile.summary(q) order by q.updated_at desc, q.case_ref desc), '[]'::jsonb)
    from (
      select c.* from casefile.cases c
      where c.workspace_id = workspace and (p_stage is null or c.stage = p_stage)
        and (p_after_time is null or (c.updated_at, c.case_ref) < (p_after_time, p_after_ref))
      order by c.updated_at desc, c.case_ref desc
      limit p_limit
    ) q
  );
end;
$$;

create function public.casefile_get_case(p_slug text, p_case_ref text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  workspace uuid := casefile.auth_workspace(p_slug, array['intake','analyst','approver']);
  record casefile.cases;
begin
  select c.* into record from casefile.cases c where c.workspace_id = workspace and c.case_ref = p_case_ref;
  if not found then
    raise exception using errcode = 'PT404', message = 'Workspace or case not found';
  end if;
  return casefile.summary(record) || jsonb_build_object('purpose', record.purpose, 'productCode', record.product_code);
end;
$$;

create function public.casefile_write_case(
  p_slug text, p_command text, p_case_ref text, p_expected_version integer, p_retry_key text, p_fields jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  workspace uuid;
  current_case casefile.cases;
  saved_receipt casefile.command_receipts;
  request_hash bytea;
  command_role text;
  old_stage text;
  new_number bigint;
  event_id uuid;
  result jsonb;
  name_field text;
  amount_field text;
  purpose_field text;
begin
  if p_command is null or p_command not in ('createCase', 'saveDraft', 'submitIntake', 'claimCase')
    or p_retry_key is null or p_retry_key !~ '^[A-Za-z0-9_-]{16,100}$'
    or p_fields is null or jsonb_typeof(p_fields) <> 'object' then
    raise exception using errcode = 'PT422', message = 'Invalid case command';
  end if;

  command_role := case when p_command = 'claimCase' then 'analyst' else 'intake' end;
  workspace := casefile.auth_workspace(p_slug, array[command_role]);
  -- Serialize membership changes with writes and recheck after acquiring the locks.
  perform 1 from casefile.memberships m where m.workspace_id = workspace and m.user_id = actor for share;
  perform 1 from casefile.membership_roles r
    where r.workspace_id = workspace and r.user_id = actor and r.role = command_role for share;
  perform casefile.auth_workspace(p_slug, array[command_role]);

  if (p_command = 'createCase' and (p_case_ref is not null or p_expected_version is not null))
    or (p_command <> 'createCase' and (p_case_ref is null or p_expected_version is null or p_expected_version < 1)) then
    raise exception using errcode = 'PT422', message = 'Invalid case reference or version';
  end if;

  if p_command in ('createCase', 'saveDraft') then
    if p_fields - array['applicantName','amountMinor','purpose'] <> '{}'::jsonb
      or exists (select 1 from jsonb_each(p_fields) as f where jsonb_typeof(f.value) not in ('string','null')) then
      raise exception using errcode = 'PT422', message = 'Invalid draft fields';
    end if;
    name_field := nullif(btrim(p_fields->>'applicantName'), '');
    amount_field := p_fields->>'amountMinor';
    purpose_field := nullif(btrim(p_fields->>'purpose'), '');
    if (name_field is not null and char_length(name_field) not between 2 and 120)
      or (purpose_field is not null and char_length(purpose_field) not between 10 and 1000)
      or (amount_field is not null and amount_field !~ '^([1-9][0-9]{0,8}|1000000000)$') then
      raise exception using errcode = 'PT422', message = 'Invalid draft fields';
    end if;
    p_fields := jsonb_build_object('applicantName', name_field, 'amountMinor', amount_field, 'purpose', purpose_field);
  elsif p_fields <> '{}'::jsonb then
    raise exception using errcode = 'PT422', message = 'Unexpected command fields';
  end if;

  request_hash := sha256(convert_to(jsonb_build_object(
    'caseRef', p_case_ref, 'version', p_expected_version, 'fields', p_fields
  )::text, 'UTF8'));
  insert into casefile.command_receipts(workspace_id, actor_id, command, retry_key, request_hash)
  values (workspace, actor, p_command, p_retry_key, request_hash) on conflict do nothing;
  select c.* into saved_receipt from casefile.command_receipts c
  where c.workspace_id = workspace and c.actor_id = actor and c.command = p_command and c.retry_key = p_retry_key
  for update;
  if saved_receipt.request_hash <> request_hash then
    raise exception using errcode = 'PT409', message = 'Retry key already used for different input';
  end if;
  if saved_receipt.response is not null then
    return saved_receipt.response;
  end if;

  if p_command = 'createCase' then
    update casefile.workspaces w set next_case_number = w.next_case_number + 1
    where w.id = workspace returning w.next_case_number - 1 into new_number;
    insert into casefile.cases(workspace_id, case_ref, applicant_name, amount_minor, purpose, intake_user_id, assigned_user_id)
    values (workspace, 'LC-' || new_number, name_field, amount_field::bigint, purpose_field, actor, actor)
    returning * into current_case;
  else
    select c.* into current_case from casefile.cases c
    where c.workspace_id = workspace and c.case_ref = p_case_ref for update;
    if not found then
      raise exception using errcode = 'PT404', message = 'Workspace or case not found';
    end if;
    if p_command in ('saveDraft', 'submitIntake') and current_case.intake_user_id <> actor then
      raise exception using errcode = 'PT403', message = 'Only the assigned intake officer can update this draft';
    end if;
    if current_case.version <> p_expected_version then
      raise exception using errcode = 'PT409', message = 'Case changed. Refresh and try again.';
    end if;
    old_stage := current_case.stage;
    if p_command = 'claimCase' then
      if current_case.stage <> 'review_ready' then
        raise exception using errcode = 'PT409', message = 'Case is no longer available to claim';
      end if;
      current_case.stage := 'in_review';
      current_case.assigned_user_id := actor;
    elsif current_case.stage <> 'draft' then
      raise exception using errcode = 'PT409', message = 'Case is no longer a draft';
    elsif p_command = 'submitIntake' then
      if current_case.applicant_name is null or current_case.amount_minor is null or current_case.purpose is null then
        raise exception using errcode = 'PT422', message = 'Applicant, amount and purpose are required to submit';
      end if;
      current_case.stage := 'review_ready';
      current_case.assigned_user_id := null;
      current_case.due_at := now() + interval '48 hours';
    else
      current_case.applicant_name := name_field;
      current_case.amount_minor := amount_field::bigint;
      current_case.purpose := purpose_field;
    end if;
    update casefile.cases c set
      stage = current_case.stage, version = c.version + 1, updated_at = clock_timestamp(),
      assigned_user_id = current_case.assigned_user_id, due_at = current_case.due_at,
      applicant_name = current_case.applicant_name, amount_minor = current_case.amount_minor, purpose = current_case.purpose
    where c.workspace_id = workspace and c.case_ref = p_case_ref returning c.* into current_case;
  end if;

  insert into casefile.case_events(workspace_id, case_ref, actor_id, command, previous_stage, stage, version)
  values (workspace, current_case.case_ref, actor, p_command, old_stage, current_case.stage, current_case.version)
  returning id into event_id;
  result := jsonb_build_object('caseRef', current_case.case_ref, 'version', current_case.version,
    'stage', current_case.stage, 'action', p_command, 'eventId', event_id);
  update casefile.command_receipts c set response = result
  where c.workspace_id = workspace and c.actor_id = actor and c.command = p_command and c.retry_key = p_retry_key;
  return result;
end;
$$;

revoke all on all functions in schema casefile from public, anon, authenticated;
revoke all on function public.casefile_list_cases(text,integer,text,timestamptz,text) from public, anon, authenticated;
revoke all on function public.casefile_get_case(text,text) from public, anon, authenticated;
revoke all on function public.casefile_write_case(text,text,text,integer,text,jsonb) from public, anon, authenticated;
grant execute on function public.casefile_list_cases(text,integer,text,timestamptz,text) to authenticated;
grant execute on function public.casefile_get_case(text,text) to authenticated;
grant execute on function public.casefile_write_case(text,text,text,integer,text,jsonb) to authenticated;

commit;
