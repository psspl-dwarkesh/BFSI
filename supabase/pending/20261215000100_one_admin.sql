begin;

-- One administrator (TODO.md item 5c). HELD FOR THE OWNER'S APPROVAL: this file is outside supabase/migrations on
-- purpose, so `npm run db:migrate` does not apply it. To apply it once approved, move it into supabase/migrations and
-- run `npm run db:migrate`.
--
-- What it does, on the live database:
--   1. The user admin account becomes "Administrator" (admin@abhaya.example, persona "admin"), with every admin role.
--      Its Supabase Auth email changes with it, because sign-in uses that email.
--   2. The seven single-purpose admin accounts (security, rules, thresholds, templates, network, models, integrations)
--      are switched off and their roles revoked. They stay in history; nothing is deleted.
--   3. Their open tasks, the access reviews they still have to decide, and the models they own move to the Administrator.
--      Pending access reviews OF those seven accounts are closed as "revoke", since the accounts are switched off.
--   4. The compliance auditor stays a separate read-only login.
--
-- The code on main already works before and after this change (sign-in cards, separation-of-duties pairs, seed).
-- It is safe to run twice. The audit trail's hash chain is written by the application, so this change is recorded by
-- the migrations table rather than by audit_events rows.


do $$
declare
  v_admin uuid;
  v_old uuid[];
  v_role text;
begin
  select id into v_admin from insure.users
   where kind = 'admin' and email in ('admin@abhaya.example', 'useradmin@abhaya.example')
   order by (email = 'admin@abhaya.example') desc
   limit 1;
  if v_admin is null then
    raise notice 'one_admin: no user admin account found, nothing changed';
    return;
  end if;

  select coalesce(array_agg(id), '{}') into v_old from insure.users
   where kind = 'admin' and id <> v_admin
     and email in ('security@abhaya.example', 'rules@abhaya.example', 'thresholds@abhaya.example', 'templates@abhaya.example',
                   'network@abhaya.example', 'models@abhaya.example', 'integration@abhaya.example');

  -- 1. The Administrator account and its sign-in email.
  update insure.users
     set email = 'admin@abhaya.example', display_name = 'Administrator', title = 'Administrator', persona = 'admin', active = true, version = version + 1
   where id = v_admin;
  update auth.users set email = 'admin@abhaya.example', updated_at = now() where id = v_admin;
  update auth.identities
     set identity_data = jsonb_set(identity_data, '{email}', to_jsonb('admin@abhaya.example'::text)), updated_at = now()
   where user_id = v_admin and provider = 'email';

  foreach v_role in array array['user_admin', 'security_admin', 'rules_configurator', 'threshold_owner', 'template_admin',
                                'network_admin', 'model_owner', 'integration_admin'] loop
    insert into insure.role_assignments(user_id, role, status, granted_by, granted_at, review_due_at)
    values (v_admin, v_role, 'active', 'migration:one_admin', now(), now() + interval '90 days')
    on conflict (user_id, role) do update set status = 'active', expires_at = null;
  end loop;

  if array_length(v_old, 1) is null then
    raise notice 'one_admin: no single-purpose admin accounts left to switch off';
    return;
  end if;

  -- 3. Hand over their work before switching them off.
  update insure.tasks set assignee_id = v_admin
   where assignee_id = any(v_old) and status in ('open', 'in_progress');
  update insure.access_reviews set reviewer_id = v_admin
   where reviewer_id = any(v_old) and decision is null and user_id <> v_admin;
  update insure.access_reviews set decision = 'revoke', decided_at = now(), note = 'Account switched off: one administrator holds every admin role'
   where user_id = any(v_old) and decision is null;
  update insure.models set owner_id = v_admin where owner_id = any(v_old);

  -- 2. Switch the seven accounts off and revoke their roles.
  update insure.role_assignments set status = 'revoked'
   where user_id = any(v_old) and status in ('active', 'pending_approval');
  update insure.users set active = false, version = version + 1 where id = any(v_old) and active;
end $$;

commit;
