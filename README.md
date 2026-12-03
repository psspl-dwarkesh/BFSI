# Casefile

Casefile is a lending-operations demo. The first runnable slice includes a public sample case and a Supabase-backed intake queue. An intake officer can create, save and submit a draft. An analyst can then claim the case. The public sample uses synthetic data.

```sh
npm ci
npm run dev
```

Open `http://localhost:3000`. For authenticated setup and an API walkthrough, see [development setup](docs/DEVELOPMENT-SETUP.md). For scope and design, use the [specification index](docs/README.md). For the next build tasks, start with [CLAUDE.md](CLAUDE.md) and the [hardening backlog](docs/HARDENING-BACKLOG.md).

`npm run check` runs ESLint, type checks and the database tests. `npm run build` produces the Next.js release build. The SQL tests use an embedded PostgreSQL runtime with a Supabase identity shim. Actual Auth and PostgREST integration has a separate verification step.
