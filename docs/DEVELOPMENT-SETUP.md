# Development setup and API walkthrough

## Run the app and tests

Use Node 24 and npm. The local public page and process health route require no Supabase credentials.

```sh
npm ci
npm run dev
npm run check
npm run build
```

`GET /api/health` is a web process liveness probe. It has no dependency check. The public page shows a static fictional example. Private endpoints require an access token from the configured Supabase project.

## Connect a disposable Supabase project

For the supplied hosted project, the simpler path is `npm run db:setup`, `npm run db:seed`, then `npm run db:check`. The setup command asks only for the password and uses the known project settings. See [database connection](DATABASE-CONNECTION.md) for the URI template and local login file. The manual instructions below also work with a separate development project.

1. With Docker running, start Supabase from this repo with `npx supabase start`. Apply pending migrations with `npx supabase migration up` if the local CLI did not already apply them. Use `npx supabase status` to find the local API URL and public key. An isolated remote development project can also use the checked-in migrations. Verify the target before applying them. [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started)
2. Copy `.env.example` to `.env.local`. Set `SUPABASE_URL` to the project API URL and `SUPABASE_PUBLISHABLE_KEY` to its publishable key. Restart the app. The public `anon` key is compatible with local stacks that use legacy keys. Keep elevated keys outside the app process.
3. Create two confirmed synthetic Auth users through the local Studio, `intake@example.test` and `analyst@example.test`, each with a password chosen for that disposable environment. Then run the following in its SQL editor as the DB owner.

```sql
begin;
insert into casefile.workspaces(slug, name)
values ('sample', 'Sample workspace') on conflict (slug) do nothing;

with identities as (
  select id from auth.users where email in ('intake@example.test', 'analyst@example.test')
)
insert into casefile.memberships(workspace_id, user_id)
select w.id, i.id from casefile.workspaces w cross join identities i where w.slug = 'sample'
on conflict do nothing;

insert into casefile.membership_roles(workspace_id, user_id, role)
select w.id, u.id, case when u.email = 'intake@example.test' then 'intake' else 'analyst' end
from casefile.workspaces w cross join auth.users u
where w.slug = 'sample' and u.email in ('intake@example.test', 'analyst@example.test')
on conflict do nothing;

select u.email, r.role from casefile.membership_roles r
join casefile.workspaces w on w.id = r.workspace_id
join auth.users u on u.id = r.user_id where w.slug = 'sample' order by r.role;
commit;
```

Confirm one row per role. Sign in using Supabase Auth's password flow and hold each `access_token` only in local process memory. Use `Authorization: Bearer <access-token>` for every request. The server verifies the token with Auth and makes database requests as that user. [Password-based Auth](https://supabase.com/docs/guides/auth/passwords)

## Open the browser workspace

1. Go to `/sign-in` and sign in as intake. Open **Sample workspace**, select **New case**, enter the synthetic case details below and click **Create draft**.
2. Open the draft, edit and save as needed, then click **Submit for review**. The review command uses the last saved version. The case and queue show **Ready for review**.
3. Open a separate browser profile or private browser window and sign in as analyst. Filter the queue to **Ready for review**, open the case, and select **Claim case**.
4. Refresh both sessions. The case shows **In review** and both can see the case history within the authorized workspace. An unrelated workspace member cannot open the link.

The private browser paths use a Supabase HTTP-only cookie session. The bearer-token API remains available as a separate integration entry point. Recovery, invitations and public demo sign-up are future paths. Run production on HTTPS so secure authentication cookies work. When smoke-testing on the same machine, use localhost or a loopback address.

## Exercise the persisted slice

| Step | Endpoint and JSON body | Expected result |
| --- | --- | --- |
| Create as intake | `POST /api/v1/workspaces/sample/cases` with `{"payload":{}}` | `201`, version 1 and a new `caseRef` |
| Save as intake | `POST /api/v1/workspaces/sample/cases/<caseRef>/commands` with `{"type":"saveDraft","expectedVersion":1,"payload":{"applicantName":"Tamarind Office Supply","amountMinor":"180000000","purpose":"Inventory financing for the next quarter."}}` | `200`, draft version 2 |
| Submit as intake | Same path, `{"type":"submitIntake","expectedVersion":2,"payload":{}}` | `200`, `review_ready` version 3 |
| Open analyst queue | `GET /api/v1/workspaces/sample/cases?stage=review_ready&limit=25` | `200` including the case |
| Claim as analyst | Same command path, `{"type":"claimCase","expectedVersion":3,"payload":{}}` | `200`, `in_review` version 4 |
| Refresh case | `GET /api/v1/workspaces/sample/cases/<caseRef>` | `200` with persisted stage and details |

For writes send `Content-Type: application/json` and generate an `Idempotency-Key`, such as a UUID, for each logical action. Keep the same key and body for an identical retry. `saveDraft` replaces the editable snapshot. Send every field to retain it. Omitted or `null` fields clear that field. Amounts are string-encoded minor units. Keep audit records in the SQL trail until the activity endpoint ships.

If `nextCursor` exists, pass it as `cursor` with the same stage filter. `asOf` records response time. The paged queue uses live keyset pagination rather than a frozen result set. `404` is used for missing membership, undisclosed capability or missing case. A known case already owned by another intake officer returns `403` for draft mutations. Conflicts return `409`; validation errors return `422`. Requests without an access token receive `401` and dependency failures return `503`. The API does not replace database data with examples during an outage.
