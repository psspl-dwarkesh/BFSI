begin;

alter table casefile.cases drop constraint cases_stage_check;
alter table casefile.cases add constraint cases_stage_check check (stage in ('draft','review_ready','in_review','needs_evidence'));
alter table casefile.cases drop constraint cases_check1;
alter table casefile.cases add constraint cases_assignment_check check (
  (stage = 'draft' and due_at is null and assigned_user_id is not distinct from intake_user_id)
  or (stage = 'review_ready' and due_at is not null and assigned_user_id is null)
  or (stage = 'in_review' and due_at is not null and assigned_user_id is not null)
  or (stage = 'needs_evidence' and due_at is not null and assigned_user_id = intake_user_id)
);

create table casefile.evidence_versions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  case_ref text not null,
  slot text not null check (slot in ('registration','inventory')),
  revision integer not null check (revision > 0),
  title text not null check (char_length(title) between 2 and 120),
  content text not null check (char_length(content) between 20 and 4000),
  author_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  verified_by uuid,
  verified_at timestamptz,
  unique (workspace_id, case_ref, slot, revision),
  foreign key (workspace_id, case_ref) references casefile.cases(workspace_id, case_ref),
  foreign key (workspace_id, author_id) references casefile.memberships(workspace_id, user_id),
  foreign key (workspace_id, verified_by) references casefile.memberships(workspace_id, user_id),
  check ((verified_by is null) = (verified_at is null))
);
create table casefile.evidence_requests (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  case_ref text not null,
  slot text not null check (slot in ('registration','inventory')),
  reason text not null check (char_length(reason) between 20 and 2000),
  requested_revision integer not null,
  created_at timestamptz not null default clock_timestamp(),
  closed_at timestamptz,
  foreign key (workspace_id, case_ref) references casefile.cases(workspace_id, case_ref)
);
create unique index evidence_request_open on casefile.evidence_requests(workspace_id, case_ref) where closed_at is null;
alter table casefile.evidence_versions enable row level security;
alter table casefile.evidence_requests enable row level security;
revoke all on casefile.evidence_versions, casefile.evidence_requests from public, anon, authenticated;

alter function public.casefile_write_case(text,text,text,integer,text,jsonb) rename to casefile_write_intake;
revoke all on function public.casefile_write_intake(text,text,text,integer,text,jsonb) from public, anon, authenticated;

create function public.casefile_write_case(
  p_slug text, p_command text, p_case_ref text, p_expected_version integer, p_retry_key text, p_fields jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  workspace uuid;
  required_role text;
  item casefile.cases;
  receipt casefile.command_receipts;
  digest bytea;
  old_stage text;
  event_id uuid;
  result jsonb;
  current_revision integer;
  evidence casefile.evidence_versions;
  request casefile.evidence_requests;
begin
  if p_command in ('createCase','saveDraft','submitIntake','claimCase') then
    return public.casefile_write_intake(p_slug,p_command,p_case_ref,p_expected_version,p_retry_key,p_fields);
  end if;
  if p_command is null or p_command not in ('addEvidence','requestEvidence','verifyEvidence','resubmitEvidence')
    or p_case_ref is null or p_expected_version is null or p_expected_version < 1
    or p_retry_key is null or p_retry_key !~ '^[A-Za-z0-9_-]{16,100}$'
    or p_fields is null or jsonb_typeof(p_fields) <> 'object' then
    raise exception using errcode = 'PT422', message = 'Invalid evidence command';
  end if;
  required_role := case when p_command in ('addEvidence','resubmitEvidence') then 'intake' else 'analyst' end;
  workspace := casefile.auth_workspace(p_slug, array[required_role]);
  perform 1 from casefile.memberships m where m.workspace_id = workspace and m.user_id = actor for share;
  perform 1 from casefile.membership_roles r where r.workspace_id = workspace and r.user_id = actor and r.role = required_role for share;
  perform casefile.auth_workspace(p_slug, array[required_role]);

  if exists (select 1 from jsonb_each(p_fields) f where jsonb_typeof(f.value) <> 'string') then
    raise exception using errcode = 'PT422', message = 'Invalid evidence fields';
  end if;
  if p_command in ('addEvidence','requestEvidence') and (
    not (p_fields ? 'slot') or p_fields->>'slot' not in ('registration','inventory')
  ) then
    raise exception using errcode = 'PT422', message = 'Select an evidence checklist item';
  end if;
  if p_command = 'addEvidence' and (
    p_fields - array['slot','title','content'] <> '{}'::jsonb
    or not (p_fields ?& array['title','content'])
    or char_length(btrim(p_fields->>'title')) not between 2 and 120
    or char_length(btrim(p_fields->>'content')) not between 20 and 4000
  ) then
    raise exception using errcode = 'PT422', message = 'Enter a title and 20 to 4000 characters of sample document text';
  elsif p_command = 'requestEvidence' and (
    p_fields - array['slot','reason'] <> '{}'::jsonb or not (p_fields ? 'reason')
    or char_length(btrim(p_fields->>'reason')) not between 20 and 2000
  ) then
    raise exception using errcode = 'PT422', message = 'Explain the evidence request in 20 to 2000 characters';
  elsif p_command = 'verifyEvidence' and (
    p_fields - array['evidenceId'] <> '{}'::jsonb or not (p_fields ? 'evidenceId')
    or p_fields->>'evidenceId' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
  ) then
    raise exception using errcode = 'PT422', message = 'Select a document version';
  elsif p_command = 'resubmitEvidence' and p_fields <> '{}'::jsonb then
    raise exception using errcode = 'PT422', message = 'Unexpected evidence fields';
  end if;

  digest := sha256(convert_to(jsonb_build_object('caseRef',p_case_ref,'version',p_expected_version,'fields',p_fields)::text,'UTF8'));
  insert into casefile.command_receipts(workspace_id,actor_id,command,retry_key,request_hash)
  values(workspace,actor,p_command,p_retry_key,digest) on conflict do nothing;
  select c.* into receipt from casefile.command_receipts c
  where c.workspace_id = workspace and c.actor_id = actor and c.command = p_command and c.retry_key = p_retry_key for update;
  if receipt.request_hash <> digest then
    raise exception using errcode = 'PT409', message = 'Retry key already used for different input';
  end if;
  if receipt.response is not null then return receipt.response; end if;

  select c.* into item from casefile.cases c where c.workspace_id = workspace and c.case_ref = p_case_ref for update;
  if not found then raise exception using errcode = 'PT404', message = 'Workspace or case not found'; end if;
  if item.assigned_user_id is distinct from actor then
    raise exception using errcode = 'PT403', message = 'Only the assigned case owner can perform this action';
  end if;
  if item.version <> p_expected_version then
    raise exception using errcode = 'PT409', message = 'Case changed. Refresh and try again.';
  end if;
  if (required_role = 'analyst' and item.stage <> 'in_review')
    or (required_role = 'intake' and item.stage not in ('draft','needs_evidence'))
    or (p_command = 'resubmitEvidence' and item.stage <> 'needs_evidence') then
    raise exception using errcode = 'PT409', message = 'Action is unavailable at the current stage';
  end if;
  old_stage := item.stage;
  select r.* into request from casefile.evidence_requests r
  where r.workspace_id = workspace and r.case_ref = p_case_ref and r.closed_at is null;

  if p_command in ('addEvidence','requestEvidence') then
    select coalesce(max(e.revision),0) into current_revision from casefile.evidence_versions e
    where e.workspace_id = workspace and e.case_ref = p_case_ref and e.slot = p_fields->>'slot';
  end if;
  if p_command = 'addEvidence' then
    if current_revision >= 20 then
      raise exception using errcode = 'PT422', message = 'This sample checklist item has reached its 20-version limit';
    end if;
    if item.stage = 'needs_evidence' and request.slot is distinct from p_fields->>'slot' then
      raise exception using errcode = 'PT422', message = 'Replace the requested checklist item';
    end if;
    insert into casefile.evidence_versions(workspace_id,case_ref,slot,revision,title,content,author_id)
    values(workspace,p_case_ref,p_fields->>'slot',current_revision+1,btrim(p_fields->>'title'),btrim(p_fields->>'content'),actor);
  elsif p_command = 'requestEvidence' then
    insert into casefile.evidence_requests(workspace_id,case_ref,slot,reason,requested_revision)
    values(workspace,p_case_ref,p_fields->>'slot',btrim(p_fields->>'reason'),current_revision);
    item.stage := 'needs_evidence'; item.assigned_user_id := item.intake_user_id;
    item.due_at := now() + interval '48 hours';
  elsif p_command = 'resubmitEvidence' then
    if request.id is null or not exists (
      select 1 from casefile.evidence_versions e where e.workspace_id = workspace and e.case_ref = p_case_ref
        and e.slot = request.slot and e.revision > request.requested_revision
    ) then
      raise exception using errcode = 'PT422', message = 'Add a new version of the requested evidence first';
    end if;
    update casefile.evidence_requests r set closed_at = clock_timestamp() where r.id = request.id;
    item.stage := 'review_ready'; item.assigned_user_id := null; item.due_at := now() + interval '48 hours';
  else
    select e.* into evidence from casefile.evidence_versions e
    where e.workspace_id = workspace and e.case_ref = p_case_ref and e.id = (p_fields->>'evidenceId')::uuid;
    if not found then raise exception using errcode = 'PT404', message = 'Document version not found'; end if;
    if evidence.verified_at is not null or exists (
      select 1 from casefile.evidence_versions e where e.workspace_id = workspace and e.case_ref = p_case_ref
      and e.slot = evidence.slot and e.revision > evidence.revision
    ) then
      raise exception using errcode = 'PT409', message = 'Select the latest unverified document version';
    end if;
    update casefile.evidence_versions e set verified_by = actor, verified_at = clock_timestamp() where e.id = evidence.id;
  end if;
  update casefile.cases c set stage = item.stage, assigned_user_id = item.assigned_user_id, due_at = item.due_at,
    version = c.version + 1, updated_at = clock_timestamp()
  where c.workspace_id = workspace and c.case_ref = p_case_ref returning c.* into item;
  insert into casefile.case_events(workspace_id,case_ref,actor_id,command,previous_stage,stage,version)
  values(workspace,p_case_ref,actor,p_command,old_stage,item.stage,item.version) returning id into event_id;
  result := jsonb_build_object('caseRef',p_case_ref,'version',item.version,'stage',item.stage,'action',p_command,'eventId',event_id);
  update casefile.command_receipts c set response = result where c.workspace_id = workspace and c.actor_id = actor and c.command = p_command and c.retry_key = p_retry_key;
  return result;
end;
$$;

alter function public.casefile_get_case(text,text) rename to casefile_get_intake;
revoke all on function public.casefile_get_intake(text,text) from public, anon, authenticated;
create function public.casefile_get_case(p_slug text,p_case_ref text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  workspace uuid := casefile.auth_workspace(p_slug,array['intake','analyst','approver']);
  result jsonb := public.casefile_get_intake(p_slug,p_case_ref);
  item casefile.cases;
  actions jsonb := result->'actions';
  versions jsonb;
  request jsonb;
begin
  select c.* into item from casefile.cases c where c.workspace_id = workspace and c.case_ref = p_case_ref;
  if item.assigned_user_id = auth.uid() then
    if item.stage in ('draft','needs_evidence') and exists (
      select 1 from casefile.membership_roles r where r.workspace_id = workspace and r.user_id = auth.uid() and r.role = 'intake'
    ) then
      actions := actions || '["addEvidence"]'::jsonb;
      if item.stage = 'needs_evidence' then actions := actions || '["resubmitEvidence"]'::jsonb; end if;
    elsif item.stage = 'in_review' and exists (
      select 1 from casefile.membership_roles r where r.workspace_id = workspace and r.user_id = auth.uid() and r.role = 'analyst'
    ) then actions := actions || '["requestEvidence","verifyEvidence"]'::jsonb;
    end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'slot',e.slot,'revision',e.revision,
    'title',e.title,'content',e.content,'createdAt',e.created_at,'verifiedAt',e.verified_at
  ) order by e.slot,e.revision desc),'[]'::jsonb) into versions from casefile.evidence_versions e
  where e.workspace_id = workspace and e.case_ref = p_case_ref;
  select jsonb_build_object('slot',r.slot,'reason',r.reason,'createdAt',r.created_at) into request
  from casefile.evidence_requests r where r.workspace_id = workspace and r.case_ref = p_case_ref and r.closed_at is null;
  return result || jsonb_build_object('actions',actions,'evidence',versions,'evidenceRequest',request);
end;
$$;
revoke all on function public.casefile_write_case(text,text,text,integer,text,jsonb), public.casefile_get_case(text,text) from public, anon, authenticated;
grant execute on function public.casefile_write_case(text,text,text,integer,text,jsonb), public.casefile_get_case(text,text) to authenticated;

create or replace function public.casefile_list_cases(
  p_slug text, p_limit integer, p_stage text, p_after_time timestamptz, p_after_ref text
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  workspace uuid := casefile.auth_workspace(p_slug, array['intake','analyst','approver']);
begin
  if p_limit is null or p_limit not between 1 and 101
    or (p_after_time is null) <> (p_after_ref is null)
    or (p_stage is not null and p_stage not in ('draft', 'review_ready', 'in_review', 'needs_evidence')) then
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


commit;
