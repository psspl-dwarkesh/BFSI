# Casefile

Casefile is a lending-operations demo. The runnable slice includes a public sample case and a signed-in Supabase workspace. An intake officer can create, save and submit a draft. An analyst can then claim the case, and both can see the recent activity. The public sample uses synthetic data.

```sh
npm ci
npm run dev
```

Open `http://localhost:3000`. For browser sign-in and an API walkthrough, see [development setup](docs/DEVELOPMENT-SETUP.md). For the next build tasks, use [CLAUDE.md](CLAUDE.md), the [full development plan](docs/FULL-DEVELOPMENT-PLAN.md), and the [hardening backlog](docs/HARDENING-BACKLOG.md).

To connect this project on another computer, run `npm run db:setup` and enter the database password. See the [connection template](docs/DATABASE-CONNECTION.md) and [deployment guide](docs/DEPLOYMENT.md). The homepage now requires its configured database connection. Seeded role login details are stored in ignored `.env.demo.local`.

`npm run check` runs ESLint, type checks and the database tests. `npm run build` produces the Next.js release build. `npm run test:live` verifies the actual Auth, PostgREST and production HTTP workflow using synthetic role accounts.
