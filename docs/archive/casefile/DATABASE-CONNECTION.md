# Database connection and portable setup

The active Supabase project is `vuamnjuiuhzinhtamhox`. Its API endpoint is `https://vuamnjuiuhzinhtamhox.supabase.co`. The project currently has the supplied dashboard name `invest`. Casefile owns the `casefile` and `casefile_ops` schemas in this database.

## Connection template

```text
postgresql://postgres.vuamnjuiuhzinhtamhox:YOUR_PERCENT_ENCODED_PASSWORD@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres
```

| Parameter | Value |
| --- | --- |
| Host | `aws-0-ap-northeast-1.pooler.supabase.com` |
| Port | `6543`, shared transaction pooler |
| Database | `postgres` |
| Username | `postgres.vuamnjuiuhzinhtamhox` |
| Certificate | [Supabase CA](../supabase/prod-ca-2021.crt) |

The password-bearing URI lives in the ignored `.env.local` file. This template and `.env.example` contain the reusable host and public API configuration. The public publishable key identifies this project and works with the database permissions. It grants no administrative access. [Supabase API keys](https://supabase.com/docs/guides/api/api-keys)

## Setup on another computer

```sh
npm ci
npm run db:setup
npm run db:check
npm run db:seed
npm run build
npm start
```

`db:setup` asks for the database password with hidden input, percent-encodes it, saves `.env.local` and applies unapplied migrations to this project. It is also usable with `DATABASE_PASSWORD` supplied by a secret store. There is no need to repeat the host, project reference or public API key for this project. For a different Supabase project, set `SUPABASE_PROJECT_REF`, `SUPABASE_DB_HOST` and its `SUPABASE_PUBLISHABLE_KEY` before setup. Supply that project's password when prompted.

Migrations run in filename order under one transaction lock. Applied migration checksums catch accidental edits, and repeat runs skip completed versions. Keep old migrations unchanged and add a new migration for subsequent changes. Use this repository’s migration runner consistently for the hosted database. Local Supabase CLI integration tests use their own disposable database and apply the same SQL at startup.

The pooler is appropriate for these unnamed queries. The runner uses a transaction-scoped advisory lock and avoids session-scoped state. Supabase’s CA certificate is verified on remote connections. Local loopback connections use the disposable development database. A persistent session connection can use port `5432` on the shared pooler if a tool requires session semantics, subject to the dashboard's current connection details. [Supabase connection guide](https://supabase.com/docs/guides/database/connecting-to-postgres) · [SSL verification](https://supabase.com/docs/guides/platform/ssl-enforcement)

## Accounts and data

`db:seed` creates two synthetic workspaces and dedicated role accounts, then records generated login details in ignored `.env.demo.local`. Existing seed accounts retain their passwords and existing unrelated users are protected from overwrite. The script provisions only the current Supabase Auth schema verified for this project. It requires the database owner connection, and is intended for the demo environment. Use managed Auth invitation/admin APIs for future customer onboarding.

Business cases, evidence, history and the public showcase copy are all read from Supabase. Marketing data lives in `casefile.public_site`, accessed through the limited `casefile_public_site()` function. Operational data stays separate and requires active membership. Updating a private case does not publish its fields to the website. Static interface labels and formatting remain application code.
