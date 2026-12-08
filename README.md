# Abhaya Insurance portal

Claims and renewal digitisation for health and motor insurance in India. One Next.js app serves four portals:
customers (`/c`), partners such as hospitals, garages, surveyors and agents (`/p`), the operations workbench (`/ops`)
and the admin console (`/admin`). Public pages: the landing page, claim intimation without an account (`/report`) and
"How we decide" (`/transparency`).

## Run it

```sh
npm ci
npm run db:setup   # asks for the Supabase database password, writes .env.local and applies migrations
npm run db:seed    # loads the book of business (wipes the insure schema first)
npm run dev        # http://localhost:3000
```

Sign in at `/sign-in` and pick a role under "Sign in as a role", or use email or mobile with a password.

## Commands

| Command | Does |
| --- | --- |
| `npm run check` | ESLint, type check and the test suite (`node --test tests/*.test.ts`) |
| `npm run build` | Production build |
| `npm run db:migrate` | Applies new files in `supabase/migrations` |
| `npm run db:seed-config` | Adds missing live configuration without touching data |

CI (`.github/workflows/ci.yml`) runs the checks and a build on every push, then seeds a disposable Supabase and builds
against it. `database.yml` applies migrations to the hosted database.

## Integrations

Each external system is optional and configured in `.env.local` (see `.env.example`):

- **Document reading:** open-source OCR (tesseract.js, pdf.js) on the server. Nothing to configure.
- **Core policy system:** `CORE_POLICY_API_URL` and `CORE_POLICY_API_KEY`. Contract in
  [docs/integrations/core-policy-api.md](docs/integrations/core-policy-api.md).
- **WhatsApp, SMS and email:** Meta WhatsApp Cloud API, Twilio or MSG91, and Resend.
- **Network finder map:** OpenFreeMap tiles, no key.

Bank account checks, payouts, the payment gateway, VAHAN and licence lookups are still simulated in
`src/server/adapters/index.ts`.

## Documentation

- [docs/README.md](docs/README.md): the requirement pack (24 sections), build guide and design tokens.
- [CLAUDE.md](CLAUDE.md): working rules for this codebase (architecture, interface rules, checks).
