begin;

create function public.casefile_list_workspaces()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(
    jsonb_build_object('slug', workspace.slug, 'name', workspace.name, 'roles', workspace.roles)
    order by workspace.name, workspace.slug
  ), '[]'::jsonb)
  from (
    select w.slug, w.name, array_agg(r.role order by r.role) as roles
    from casefile.workspaces w
    join casefile.memberships m on m.workspace_id = w.id
    join casefile.membership_roles r using (workspace_id, user_id)
    where m.user_id = auth.uid() and m.active
    group by w.slug, w.name
  ) workspace;
$$;

create or replace function public.casefile_get_case(p_slug text, p_case_ref text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  workspace uuid := casefile.auth_workspace(p_slug, array['intake','analyst','approver']);
  actor uuid := auth.uid();
  item casefile.cases;
  actions text[] := array[]::text[];
  history jsonb;
begin
  select c.* into item from casefile.cases c where c.workspace_id = workspace and c.case_ref = p_case_ref;
  if not found then
    raise exception using errcode = 'PT404', message = 'Workspace or case not found';
  end if;

  if item.stage = 'draft' and item.intake_user_id = actor and exists (
    select 1 from casefile.membership_roles r where r.workspace_id = workspace and r.user_id = actor and r.role = 'intake'
  ) then
    actions := array['saveDraft', 'submitIntake'];
  elsif item.stage = 'review_ready' and exists (
    select 1 from casefile.membership_roles r where r.workspace_id = workspace and r.user_id = actor and r.role = 'analyst'
  ) then
    actions := array['claimCase'];
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id, 'version', e.version, 'action', e.command, 'stage', e.stage,
    'createdAt', e.created_at, 'performedByViewer', e.actor_id = actor
  ) order by e.version desc), '[]'::jsonb) into history
  from (
    select ev.* from casefile.case_events ev where ev.workspace_id = workspace and ev.case_ref = p_case_ref
    order by ev.version desc limit 30
  ) e;

  return casefile.summary(item) || jsonb_build_object(
    'purpose', item.purpose, 'productCode', item.product_code, 'actions', actions, 'activity', history
  );
end;
$$;

revoke all on function public.casefile_list_workspaces() from public, anon, authenticated;
grant execute on function public.casefile_list_workspaces() to authenticated;

commit;
