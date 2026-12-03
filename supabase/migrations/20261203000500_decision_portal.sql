begin;

alter table casefile.case_events add column details jsonb not null default '{}'::jsonb;

alter table casefile.cases drop constraint cases_stage_check;
alter table casefile.cases add constraint cases_stage_check check (stage in ('draft','review_ready','in_review','needs_evidence','decision_ready','approved','declined'));
alter table casefile.cases drop constraint cases_assignment_check;
alter table casefile.cases add constraint cases_assignment_check check (
  (stage = 'draft' and due_at is null and assigned_user_id is not distinct from intake_user_id)
  or (stage = 'review_ready' and due_at is not null and assigned_user_id is null)
  or (stage = 'in_review' and due_at is not null and assigned_user_id is not null)
  or (stage = 'needs_evidence' and due_at is not null and assigned_user_id = intake_user_id)
  or (stage = 'decision_ready' and due_at is not null)
  or (stage in ('approved','declined') and due_at is null and assigned_user_id is null)
);

create table casefile.assessment_drafts (
  workspace_id uuid not null,
  case_ref text not null,
  author_id uuid not null,
  outcome text not null check (outcome in ('approve','decline')),
  reason text not null check (reason in ('evidence_reviewed','insufficient_evidence','request_outside_sample_policy','review_outcome')),
  rationale text not null check (char_length(rationale) between 20 and 2000),
  primary key(workspace_id,case_ref,author_id),
  foreign key(workspace_id,case_ref) references casefile.cases(workspace_id,case_ref),
  foreign key(workspace_id,author_id) references casefile.memberships(workspace_id,user_id)
);
create table casefile.assessments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  case_ref text not null,
  revision integer not null,
  author_id uuid not null,
  outcome text not null check (outcome in ('approve','decline')),
  reason text not null,
  rationale text not null,
  evidence jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  unique(workspace_id,case_ref,revision),
  unique(workspace_id,case_ref,id),
  foreign key(workspace_id,case_ref) references casefile.cases(workspace_id,case_ref),
  foreign key(workspace_id,author_id) references casefile.memberships(workspace_id,user_id)
);
create table casefile.decisions (
  workspace_id uuid not null,
  case_ref text not null,
  assessment_id uuid not null,
  actor_id uuid not null,
  outcome text not null check (outcome in ('approved','declined')),
  reason text not null,
  rationale text not null,
  created_at timestamptz not null default clock_timestamp(),
  primary key(workspace_id,case_ref),
  foreign key(workspace_id,case_ref,assessment_id) references casefile.assessments(workspace_id,case_ref,id),
  foreign key(workspace_id,actor_id) references casefile.memberships(workspace_id,user_id)
);
alter table casefile.assessment_drafts enable row level security;
alter table casefile.assessments enable row level security;
alter table casefile.decisions enable row level security;
revoke all on casefile.assessment_drafts,casefile.assessments,casefile.decisions from public,anon,authenticated;

alter function public.casefile_write_case(text,text,text,integer,text,jsonb) rename to casefile_write_evidence;
revoke all on function public.casefile_write_evidence(text,text,text,integer,text,jsonb) from public,anon,authenticated;
create function public.casefile_write_case(
  p_slug text,p_command text,p_case_ref text,p_expected_version integer,p_retry_key text,p_fields jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  workspace uuid;
  required_role text;
  item casefile.cases;
  receipt casefile.command_receipts;
  assessment casefile.assessments;
  draft casefile.assessment_drafts;
  snapshot jsonb;
  digest bytea;
  old_stage text;
  event_id uuid;
  result jsonb;
begin
  if p_command in ('createCase','saveDraft','submitIntake','claimCase','addEvidence','requestEvidence','verifyEvidence','resubmitEvidence') then
    return public.casefile_write_evidence(p_slug,p_command,p_case_ref,p_expected_version,p_retry_key,p_fields);
  end if;
  if p_command is null or p_command not in ('saveAssessmentDraft','submitAssessment','claimDecision','returnForReassessment','recordDecision')
    or p_case_ref is null or p_expected_version is null or p_expected_version < 1
    or p_retry_key is null or p_retry_key !~ '^[A-Za-z0-9_-]{16,100}$'
    or p_fields is null or jsonb_typeof(p_fields) <> 'object' then
    raise exception using errcode='PT422',message='Invalid review command';
  end if;
  required_role := case when p_command in ('saveAssessmentDraft','submitAssessment') then 'analyst' else 'approver' end;
  workspace := casefile.auth_workspace(p_slug,array[required_role]);
  perform 1 from casefile.memberships m where m.workspace_id=workspace and m.user_id=actor for share;
  perform 1 from casefile.membership_roles r where r.workspace_id=workspace and r.user_id=actor and r.role=required_role for share;
  perform casefile.auth_workspace(p_slug,array[required_role]);
  if exists(select 1 from jsonb_each(p_fields) f where jsonb_typeof(f.value)<>'string') then
    raise exception using errcode='PT422',message='Invalid review fields';
  end if;
  if p_command in ('saveAssessmentDraft','recordDecision') then
    if not(p_fields ?& array['outcome','reason','rationale']) or p_fields-array['outcome','reason','rationale']<>'{}'::jsonb
      or char_length(btrim(p_fields->>'rationale')) not between 20 and 2000 then
      raise exception using errcode='PT422',message='Provide an outcome, reason and rationale of 20 to 2000 characters';
    end if;
    if (p_command='saveAssessmentDraft' and p_fields->>'outcome' not in ('approve','decline'))
      or (p_command='recordDecision' and p_fields->>'outcome' not in ('approved','declined'))
      or (p_fields->>'outcome' in ('approve','approved') and p_fields->>'reason'<>'evidence_reviewed')
      or (p_fields->>'outcome' in ('decline','declined') and p_fields->>'reason' not in ('insufficient_evidence','request_outside_sample_policy','review_outcome')) then
      raise exception using errcode='PT422',message='Select a reason that matches the outcome';
    end if;
  elsif p_command='returnForReassessment' then
    if not(p_fields ? 'rationale') or p_fields-array['rationale']<>'{}'::jsonb
      or char_length(btrim(p_fields->>'rationale')) not between 20 and 2000 then
      raise exception using errcode='PT422',message='Explain why reassessment is needed';
    end if;
  elsif p_fields<>'{}'::jsonb then
    raise exception using errcode='PT422',message='Unexpected review fields';
  end if;
  digest:=sha256(convert_to(jsonb_build_object('caseRef',p_case_ref,'version',p_expected_version,'fields',p_fields)::text,'UTF8'));
  insert into casefile.command_receipts(workspace_id,actor_id,command,retry_key,request_hash)
  values(workspace,actor,p_command,p_retry_key,digest) on conflict do nothing;
  select c.* into receipt from casefile.command_receipts c where c.workspace_id=workspace and c.actor_id=actor and c.command=p_command and c.retry_key=p_retry_key for update;
  if receipt.request_hash<>digest then raise exception using errcode='PT409',message='Retry key already used for different input'; end if;
  if receipt.response is not null then return receipt.response; end if;
  select c.* into item from casefile.cases c where c.workspace_id=workspace and c.case_ref=p_case_ref for update;
  if not found then raise exception using errcode='PT404',message='Workspace or case not found'; end if;
  if item.version<>p_expected_version then raise exception using errcode='PT409',message='Case changed. Refresh and try again.'; end if;
  old_stage:=item.stage;
  if required_role='analyst' then
    if item.stage<>'in_review' or item.assigned_user_id is distinct from actor then
      raise exception using errcode='PT403',message='Only the assigned analyst can assess a case in review';
    end if;
    if p_command='saveAssessmentDraft' then
      insert into casefile.assessment_drafts(workspace_id,case_ref,author_id,outcome,reason,rationale)
      values(workspace,p_case_ref,actor,p_fields->>'outcome',p_fields->>'reason',btrim(p_fields->>'rationale'))
      on conflict(workspace_id,case_ref,author_id) do update set outcome=excluded.outcome,reason=excluded.reason,rationale=excluded.rationale;
    else
      select d.* into draft from casefile.assessment_drafts d where d.workspace_id=workspace and d.case_ref=p_case_ref and d.author_id=actor;
      if not found then raise exception using errcode='PT422',message='Save an assessment before submitting'; end if;
      select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'slot',e.slot,'title',e.title,'revision',e.revision,'verifiedAt',e.verified_at) order by e.slot),'[]'::jsonb)
      into snapshot from (
        select distinct on(v.slot) v.* from casefile.evidence_versions v where v.workspace_id=workspace and v.case_ref=p_case_ref order by v.slot,v.revision desc
      ) e;
      if draft.outcome='approve' and (jsonb_array_length(snapshot)<>2 or exists(select 1 from jsonb_array_elements(snapshot) e where e->>'verifiedAt' is null)) then
        raise exception using errcode='PT422',message='Verify both current checklist documents before recommending approval';
      end if;
      if draft.outcome='decline' and draft.reason<>'insufficient_evidence' and (jsonb_array_length(snapshot)<>2 or exists(select 1 from jsonb_array_elements(snapshot) e where e->>'verifiedAt' is null)) then
        raise exception using errcode='PT422',message='Use insufficient evidence or complete verification before submitting';
      end if;
      insert into casefile.assessments(workspace_id,case_ref,revision,author_id,outcome,reason,rationale,evidence)
      select workspace,p_case_ref,coalesce(max(a.revision),0)+1,actor,draft.outcome,draft.reason,draft.rationale,snapshot
      from casefile.assessments a where a.workspace_id=workspace and a.case_ref=p_case_ref;
      item.stage:='decision_ready';item.assigned_user_id:=null;item.due_at:=now()+interval '48 hours';
    end if;
  else
    select a.* into assessment from casefile.assessments a where a.workspace_id=workspace and a.case_ref=p_case_ref order by a.revision desc limit 1;
    if item.stage<>'decision_ready' or assessment.id is null then raise exception using errcode='PT409',message='Case is not ready for a decision'; end if;
    if assessment.author_id=actor then raise exception using errcode='PT403',message='An independent approver must review this recommendation'; end if;
    if p_command='claimDecision' then
      if item.assigned_user_id is not null then raise exception using errcode='PT409',message='Decision is already assigned'; end if;
      item.assigned_user_id:=actor;
    else
      if item.assigned_user_id is distinct from actor then raise exception using errcode='PT403',message='Claim this decision before acting'; end if;
      if p_command='returnForReassessment' then
        item.stage:='review_ready';item.assigned_user_id:=null;item.due_at:=now()+interval '48 hours';
      else
        if p_fields->>'outcome'='approved' and assessment.outcome<>'approve' then
          raise exception using errcode='PT422',message='Return for reassessment before approving a decline recommendation';
        end if;
        insert into casefile.decisions(workspace_id,case_ref,assessment_id,actor_id,outcome,reason,rationale)
        values(workspace,p_case_ref,assessment.id,actor,p_fields->>'outcome',p_fields->>'reason',btrim(p_fields->>'rationale'));
        item.stage:=p_fields->>'outcome';item.assigned_user_id:=null;item.due_at:=null;
      end if;
    end if;
  end if;
  update casefile.cases c set stage=item.stage,assigned_user_id=item.assigned_user_id,due_at=item.due_at,version=c.version+1,updated_at=clock_timestamp()
  where c.workspace_id=workspace and c.case_ref=p_case_ref returning c.* into item;
  insert into casefile.case_events(workspace_id,case_ref,actor_id,command,previous_stage,stage,version,details)
  values(workspace,p_case_ref,actor,p_command,old_stage,item.stage,item.version,
    case when p_command='returnForReassessment' then jsonb_build_object('rationale',btrim(p_fields->>'rationale')) else '{}'::jsonb end) returning id into event_id;
  result:=jsonb_build_object('caseRef',p_case_ref,'version',item.version,'stage',item.stage,'action',p_command,'eventId',event_id);
  update casefile.command_receipts c set response=result where c.workspace_id=workspace and c.actor_id=actor and c.command=p_command and c.retry_key=p_retry_key;
  return result;
end;
$$;

alter function public.casefile_get_case(text,text) rename to casefile_get_evidence;
revoke all on function public.casefile_get_evidence(text,text) from public,anon,authenticated;
create function public.casefile_get_case(p_slug text,p_case_ref text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  workspace uuid:=casefile.auth_workspace(p_slug,array['intake','analyst','approver']);
  result jsonb:=public.casefile_get_evidence(p_slug,p_case_ref);
  item casefile.cases;
  assessment casefile.assessments;
  own_draft jsonb;
  final_decision jsonb;
  actions jsonb:=result->'actions';
begin
  select c.* into item from casefile.cases c where c.workspace_id=workspace and c.case_ref=p_case_ref;
  select a.* into assessment from casefile.assessments a where a.workspace_id=workspace and a.case_ref=p_case_ref order by a.revision desc limit 1;
  if item.stage='in_review' and item.assigned_user_id=auth.uid() and exists(select 1 from casefile.membership_roles r where r.workspace_id=workspace and r.user_id=auth.uid() and r.role='analyst') then
    actions:=actions || '["saveAssessmentDraft","submitAssessment"]'::jsonb;
    select jsonb_build_object('outcome',d.outcome,'reason',d.reason,'rationale',d.rationale) into own_draft
    from casefile.assessment_drafts d where d.workspace_id=workspace and d.case_ref=p_case_ref and d.author_id=auth.uid();
  elsif item.stage='decision_ready' and assessment.author_id<>auth.uid() and exists(select 1 from casefile.membership_roles r where r.workspace_id=workspace and r.user_id=auth.uid() and r.role='approver') then
    if item.assigned_user_id is null then actions:=actions || '["claimDecision"]'::jsonb;
    elsif item.assigned_user_id=auth.uid() then actions:=actions || '["recordDecision","returnForReassessment"]'::jsonb;
    end if;
  end if;
  select jsonb_build_object('outcome',d.outcome,'reason',d.reason,'rationale',d.rationale,'createdAt',d.created_at) into final_decision
  from casefile.decisions d where d.workspace_id=workspace and d.case_ref=p_case_ref;
  return result || jsonb_build_object('actions',actions,'assessmentDraft',own_draft,
    'assessment',case when assessment.id is null then null else jsonb_build_object('revision',assessment.revision,'outcome',assessment.outcome,'reason',assessment.reason,'rationale',assessment.rationale,'evidence',assessment.evidence,'createdAt',assessment.created_at) end,
    'decision',final_decision,'activity',(
      select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'version',e.version,'action',e.command,'stage',e.stage,
        'createdAt',e.created_at,'performedByViewer',e.actor_id=auth.uid(),'note',e.details->>'rationale') order by e.version desc),'[]'::jsonb)
      from (select ev.* from casefile.case_events ev where ev.workspace_id=workspace and ev.case_ref=p_case_ref order by ev.version desc limit 30) e
    ));
end;
$$;

create function public.casefile_workspace_overview(p_slug text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  workspace uuid:=casefile.auth_workspace(p_slug,array['intake','analyst','approver','auditor']);
begin
  return jsonb_build_object('asOf',now(),'total',(select count(*) from casefile.cases c where c.workspace_id=workspace),
    'stages',(select coalesce(jsonb_object_agg(stage,amount),'{}'::jsonb) from(select c.stage,count(*) as amount from casefile.cases c where c.workspace_id=workspace group by c.stage) counts),
    'overdue',(select count(*) from casefile.cases c where c.workspace_id=workspace and c.due_at<now()),
    'assigned',(select count(*) from casefile.cases c where c.workspace_id=workspace and c.assigned_user_id=auth.uid()));
end;
$$;
create function public.casefile_audit(p_slug text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  workspace uuid:=casefile.auth_workspace(p_slug,array['intake','analyst','approver','auditor']);
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'caseRef',e.case_ref,'action',e.command,'stage',e.stage,'version',e.version,'createdAt',e.created_at) order by e.created_at desc,e.id),'[]'::jsonb)
    from(select ev.* from casefile.case_events ev where ev.workspace_id=workspace order by ev.created_at desc,ev.id limit 100) e);
end;
$$;
revoke all on function public.casefile_write_case(text,text,text,integer,text,jsonb),public.casefile_get_case(text,text),public.casefile_workspace_overview(text),public.casefile_audit(text) from public,anon,authenticated;
grant execute on function public.casefile_write_case(text,text,text,integer,text,jsonb),public.casefile_get_case(text,text),public.casefile_workspace_overview(text),public.casefile_audit(text) to authenticated;
update casefile.public_site set content=jsonb_set(content,'{actionLabel}','"Open the portal demo"'::jsonb),updated_at=now() where id=true;

drop function public.casefile_list_cases(text,integer,text,timestamptz,text);
create function public.casefile_list_cases(
  p_slug text, p_limit integer, p_stage text, p_after_time timestamptz, p_after_ref text, p_search text default ''
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  workspace uuid := casefile.auth_workspace(p_slug, array['intake','analyst','approver']);
begin
  if p_search is null or char_length(p_search)>100 or p_limit is null or p_limit not between 1 and 101
    or (p_after_time is null) <> (p_after_ref is null)
    or (p_stage is not null and p_stage not in ('draft', 'review_ready', 'in_review', 'needs_evidence', 'decision_ready', 'approved', 'declined')) then
    raise exception using errcode = 'PT422', message = 'Invalid queue filters';
  end if;
  return (
    select coalesce(jsonb_agg(casefile.summary(q) order by q.updated_at desc, q.case_ref desc), '[]'::jsonb)
    from (
      select c.* from casefile.cases c
      where c.workspace_id = workspace and (p_stage is null or c.stage = p_stage)
        and (p_search='' or position(lower(p_search) in lower(c.case_ref || ' ' || coalesce(c.applicant_name,'')))>0)
        and (p_after_time is null or (c.updated_at, c.case_ref) < (p_after_time, p_after_ref))
      order by c.updated_at desc, c.case_ref desc
      limit p_limit
    ) q
  );
end;
$$;


revoke all on function public.casefile_list_cases(text,integer,text,timestamptz,text,text) from public,anon,authenticated;
grant execute on function public.casefile_list_cases(text,integer,text,timestamptz,text,text) to authenticated;
commit;
