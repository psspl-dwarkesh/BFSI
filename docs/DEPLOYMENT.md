# GitHub and Vercel deployment

## Quality pipeline

[Application checks](../.github/workflows/ci.yml) runs on pushes and pull requests. It performs install, lint, type checking, embedded database tests and the production build. An independent job starts disposable Supabase in Docker, seeds synthetic roles and runs the real Auth, PostgREST and production HTTP workflow. Integration environment files and credentials stay on the ephemeral runner.

Vercel's connected Git integration creates production deployments from `main` and preview deployments from other branches. GitHub checks run alongside those deployments. [Apply database migrations](../.github/workflows/database.yml) is a separately dispatched workflow for the hosted database. Apply forward-compatible schema changes before code that depends on them. These workflows use the following configuration.

| Setting | Where to store |
| --- | --- |
| `DATABASE_URL` | GitHub Actions repository secret, for the migration job only |
| `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | GitHub Actions repository variables |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | GitHub Actions variables and Vercel preview/production environment variables |

The Next.js runtime uses the Supabase API and the request’s user identity. It does not need the database owner URI. Vercel environment variables must exist before deploying. `.vercel`, `.env.local`, and `.env.demo.local` are ignored by Git. The password-bearing connection string never belongs in a workflow file, Markdown, command output or Git remote URL.

## Release checks

1. Verify the applied schema with `npm run db:check` and repeat migration command to confirm it is safe to rerun.
2. Run `npm run check`, `npm run build` and `npm run test:live` against the intended disposable or synthetic project. Live checks retain a clearly named synthetic verification case.
3. Deploy a preview, open the public homepage and sign-in page, and confirm the DB-backed copy renders. Verify private routes redirect when signed out and exercise the intake/analyst journey with separate accounts.
4. Confirm the production hostname and the Auth site/redirect configuration where callback-based flows are enabled. Password sign-in currently uses the same-site server action and has no email callback dependency.

The repository’s `vercel.json` selects the Next.js framework, Node version from `package.json`, and Tokyo function region to match the supplied Supabase pooler. `npm run deploy:configure` sets the GitHub migration secret and project variables through the local Git credential manager. Application deployments use Vercel’s existing GitHub connection. The live production URL is [Casefile](https://casefile-prakash-infotech.vercel.app). Exact completed steps are recorded in [implementation status](IMPLEMENTATION-STATUS.md).

The local Vercel CLI is installed globally. Use `vercel deploy --prod --yes --scope dwarkesh5` for a direct release when needed, and keep the Git integration as the normal push-to-deploy path. A live remote verification can use `APP_BASE_URL=https://casefile-prakash-infotech.vercel.app npm run test:live` in a shell that supports that environment-variable syntax. It uses the role credentials stored locally and retains a synthetic verification record.
