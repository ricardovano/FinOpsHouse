# FinOps House

Family finance portal: budgets, spending, savings goals, accounts, and loan balances in a single dashboard, with per-member authentication, bank statement imports, and Open Finance synchronization via Pluggy (Meu Pluggy).

> **Note:** Project documentation is written in English, while the application UI and default categories are in Brazilian Portuguese (`pt-BR`), using BRL currency and the `America/Sao_Paulo` timezone.

## Stack

- **Next.js 16** (App Router, Turbopack, React 19)
- **TypeScript**
- **SQLite + Prisma 7** (driver adapter `@prisma/adapter-better-sqlite3`)
- **Tailwind CSS 4** with a custom design system (no UI component library)
- **lucide-react** for icons
- **bcryptjs** for password hashing (database-backed sessions)
- **zod** for validating server actions and ingestion payloads

## Getting started

Requirements: Node.js `^20.19`, `^22.12`, or `>=24.0` (required by Prisma 7; Next.js 16 itself requires `>=20.9.0`).

```bash
npm install

# Copy the environment template (.env is gitignored; never commit real secrets)
cp .env.example .env

# Generate Prisma Client, apply migrations, and seed demo data if the database is empty
npm run setup

npm run dev
```

Open [http://localhost:3200](http://localhost:3200) (`dev` and `start` both run on port `3200`).

On Windows PowerShell, use `Copy-Item .env.example .env` instead of `cp`.

### Initial sign-in and demo seed

The seed (`prisma/seed.ts`) is **non-destructive**: it checks whether any household already exists and **skips immediately** if the database has been initialized, so it can never overwrite real accounts, transactions, or Pluggy connections. `npm run db:seed` does **not** reset or reload data. To wipe and recreate a local database from scratch, use `npm run db:reset` (this **permanently deletes all local data** via `prisma migrate reset --force` and then runs the seed).

When run against an empty database, the seed creates a household (`SEED_HOUSEHOLD_NAME`, default `"Casa de Demonstração"`), 4 members covering all roles, 5 accounts, default categories, budgets for the last 3 months, 4 savings goals, categorization rules, and a deterministic set of demo transactions spread over 4 months.

Seeded users (override the admin email with `SEED_ADMIN_EMAIL`):

| Member | Default email | Role / permission |
| --- | --- | --- |
| Administrador | `admin@finopshouse.local` | `ADMIN` (full access) |
| Membro Demo | `membro@finopshouse.local` | `MEMBER` (read/write financial data) |
| Leitor Demo 1 | `leitor1@finopshouse.local` | `VIEWER` (read-only) |
| Leitor Demo 2 | `leitor2@finopshouse.local` | `VIEWER` (read-only) |

**Password:** no password is hardcoded in the repository.

- Set `SEED_DEMO_PASSWORD` in `.env` before running the seed to choose the initial password for all 4 seeded users (use at least 8 characters).
- If `SEED_DEMO_PASSWORD` is unset or empty, a cryptographically random password is generated and printed **once** to the terminal at the end of the seed run (`Initial password (all 4 seeded users): ...`).

Change passwords after signing in under **Settings** (`/settings`, minimum 8 characters). Existing databases are never affected by seed configuration changes.

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes (via `prisma.config.ts`) | SQLite URL, default `"file:./prisma/dev.db"`. Relative paths are resolved from the project root for both Prisma CLI and the app runtime. |
| `COOKIE_SECURE` | No | Set to `"true"` to force `Secure` on the session cookie when HTTPS is terminated outside a proxy that sends `x-forwarded-proto` (e.g., direct TLS on Node). |
| `PLUGGY_CLIENT_ID` | For Open Finance | Pluggy application Client ID from [dashboard.pluggy.ai](https://dashboard.pluggy.ai). Leave unset to use manual file imports only. |
| `PLUGGY_CLIENT_SECRET` | For Open Finance | Pluggy application Client Secret. Keep only in `.env` (never committed). |
| `PLUGGY_API_URL` | No | Overrides the Pluggy API base URL (default `https://api.pluggy.ai`), e.g. for a sandbox or proxy. |
| `SEED_ADMIN_EMAIL` | No | Initial admin email used by the seed on an empty database (default `admin@finopshouse.local`). |
| `SEED_DEMO_PASSWORD` | No | Initial password for the 4 seeded users. If unset, a random password is generated and printed to the console. |
| `SEED_HOUSEHOLD_NAME` | No | Initial household name used by the seed (default `"Casa de Demonstração"`). |
| `FGTS_BALANCE_CENTS` | No | Optional manual FGTS balance in integer cents (read server-side). When set to a non-negative integer, the dashboard shows an FGTS card; otherwise the card is hidden. |

Restart the dev server after changing `.env` values.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server with Turbopack on port 3200 |
| `npm run build` | Production build |
| `npm start` | Serve production build on port 3200 |
| `npm run typecheck` | TypeScript check (`tsc --noEmit`) |
| `npm run lint` | ESLint |
| `npm test` | Unit tests (`node --test` with `tsx`) |
| `npm run db:generate` | Generate Prisma Client into `src/generated/prisma` (tracked in the repo) |
| `npm run db:migrate` | Create/apply migrations in development (`prisma migrate dev`) |
| `npm run db:push` | Push schema directly to the database (`prisma db push`) |
| `npm run db:seed` | Run `prisma db seed` — seeds **only** if no household exists; never resets data |
| `npm run db:reset` | **Destructive:** drops and recreates the database, applies migrations, and runs seed |
| `npm run db:studio` | Open Prisma Studio |
| `npm run setup` | `prisma generate && prisma migrate deploy && prisma db seed` |

## Project structure

```
prisma/
  schema.prisma          # data model and enums
  migrations/            # versioned SQL migrations
  seed.ts                # deterministic, non-destructive demo seed
src/
  app/
    login/               # sign-in page and form
    (app)/               # authenticated area
      dashboard/         # KPIs, budgets, category breakdown, loan payoff progress
      transactions/      # filters, table, inline category changes
      budgets/           # monthly category limits and copy actions
      goals/             # savings goals / reserves and contributions
      accounts/          # accounts, balances, and import history
      connections/       # Pluggy (Meu Pluggy) linking, sync, and unlinking
      import/            # import wizard (upload -> preview -> commit)
      categories/        # categories and categorization rules
      settings/          # household name, members, roles, and password change
    actions/             # server actions (auth, budgets, accounts, settings, etc.)
    api/
      events/            # SSE stream for real-time UI refresh
      import/            # preview and commit endpoints
      pluggy/            # items listing, link, and sync endpoints
  components/            # UI primitives, SVG charts, dialogs, sidebar, live sync
  generated/prisma/      # generated Prisma Client (regenerate with db:generate)
  lib/
    auth.ts              # sessions, guards, roles, password hashing
    finance.ts           # financial aggregations and dashboard Pluggy loan queries
    categorize.ts        # rule engine and default rules
    ingestion/           # OFX/CSV/JSON adapters, decoding, import service
    pluggy/              # Pluggy HTTP client, mapping, and sync service
    money.ts, dates.ts   # integer cents helpers and America/Sao_Paulo calendar
prisma.config.ts         # Prisma CLI configuration (schema, migrations, seed command)
```

## Financial model

- Amounts are stored as **integer cents**. Negative = outflow, positive = inflow.
- Transaction dates are normalized to **UTC midnight**; the current month and month ranges are computed in the `America/Sao_Paulo` timezone.
- **Transfers** affect account balances but are excluded from income, expense, and savings-rate totals via categories with `kind = TRANSFER`.
- A local account's balance is `openingBalanceCents + sum(transactions)`, except Open Finance-linked accounts, which display the institution-reported balance (`externalBalanceCents`).
- Budget limits are per category and month (unique `categoryId + month`). Budget spending includes **pending** commitments such as credit card purchases not yet posted on a bill. Limits can be copied from the previous month or replicated across the reference month and the previous five months (existing limits are never overwritten).
- Loans on the dashboard come from connected Pluggy items (`getDashboardPluggyLoans` in `src/lib/finance.ts`): home financing (`FINANCIAMENTO_HABITACIONAL`), active consigned payroll loans (`CONSIGNACAO` with outstanding balance and remaining installments), and vehicle loans (`VEICULO` in the loan type). Contracts not exposed by the institution show an informational empty state.

## Statement imports

Flow:

1. Upload a file in `/import` and choose the target account (max file size 10 MB, max 5,000 transactions per file).
2. `POST /api/import/preview` decodes the file, detects the adapter, and returns a normalized preview.
3. The wizard lets you uncheck rows, adjust categories, and review duplicates.
4. `POST /api/import/commit` writes rows in a database transaction, records an `ImportBatch`, and publishes an SSE event.

Adapters in `src/lib/ingestion/`:

- `ofx.ts` — OFX/QFX (tags `STMTTRN`, `DTPOSTED`, `TRNAMT`, `FITID`)
- `csv.ts` — CSV/TXT with delimiter and column detection, Brazilian-formatted amounts, and separate debit/credit columns
- `json.ts` — normalized transaction list (also used as the entry point for API/MCP-style payloads: map a provider response to `{ date, amount, description, externalId, category? }`)

Encoding: files are decoded as strict UTF-8 first, falling back to `windows-1252` for Brazilian bank exports.

Deduplication uses `externalId` per account (`@@unique([accountId, externalId])`). OFX uses `FITID`; CSV/JSON derive a stable identifier from date, amount, description, and occurrence. Rows already present in the account are skipped on commit.

Automatic categorization:

- A category hint from the file (matched by name) takes priority when present.
- Otherwise, the first enabled rule that matches wins (lowest `priority` value first).
- Rules support `CONTAINS`, `STARTS_WITH`, and `REGEX`, matched against normalized text (lowercase, accent-stripped). Invalid regex patterns are ignored without aborting the import.

## Open Finance with Meu Pluggy

The portal reads bank accounts and credit cards (e.g. Itaú, Nubank, and other supported institutions) through the official [Pluggy](https://pluggy.ai) API using the **Meu Pluggy** personal-use model. Bank linking and consent happen **outside** this portal.

Setup:

1. Create a free account at [meu.pluggy.ai](https://meu.pluggy.ai) and connect your banks there.
2. In [dashboard.pluggy.ai](https://dashboard.pluggy.ai), create an application and copy its **Client ID** and **Client Secret**.
3. Enable the **MeuPluggy** connector on that application and authorize the banks you already connected in Meu Pluggy.
4. Add `PLUGGY_CLIENT_ID` and `PLUGGY_CLIENT_SECRET` to `.env` and restart the server.
5. Open **Connections** (`/connections`), click **Buscar conexões** to find authorized items, or paste an `itemId` manually. Connecting validates the item, creates matching local accounts and `BankConnection` rows, and runs the initial sync.

How synchronization works:

- `GET /api/pluggy/items` lists unlinked application items via Pluggy `GET /v2/items`. Item listing is **opt-in** on some plans and can return `403` (`LIST_ITEMS_FEATURE_NOT_ENABLED`); in that case, use manual `itemId` entry (you only need to enter it once per item).
- `POST /api/pluggy/link` accepts `{ "itemId": "..." }` and creates local `BANK`/`CREDIT` accounts for the item. The initial sync fetches up to 365 days of transaction history (the history window provided by Pluggy).
- `POST /api/pluggy/sync` accepts an optional `{ "connectionId": "..." }` to sync one connection, or `{}` to sync all connections for the household. Updates are **on demand** (via the Sync buttons in the UI); there is no built-in webhook receiver or scheduler.
- Incremental syncs merge two queries: items created recently (`createdAtFrom` over the last 7 days, catching late-arriving entries) and a date-based re-read of the last 45 days (catching `PENDING -> POSTED` transitions and amount/date/description updates). Results are deduplicated by Pluggy transaction ID.
- On credit cards, open-bill `PENDING` purchases are imported as `PENDING` because they are useful for budgeting. On checking accounts, `PENDING` entries (usually future scheduled transfers) are ignored.
- Credit card purchases are stored as negative amounts (expenses); card bill payments are mapped to the transfer category so paying a bill does not double-count spending. Credit card balances are stored as negative debt (`externalBalanceCents`).
- Syncing never deletes local transactions and never overwrites a category manually chosen in the portal (nor notes). A bank category hint or local rule only fills transactions that still have no category.
- Disconnecting removes the `BankConnection` link and clears `externalBalanceCents` (so the account falls back to `openingBalanceCents + sum(transactions)`), but keeps the local account and all imported transaction history.
- Pluggy API keys are cached in memory with a TTL below their 2-hour lifetime and refreshed once automatically on a `401` response.

## Real-time updates

Mutations publish events to an in-process `EventEmitter`. `GET /api/events` exposes a per-household Server-Sent Events (SSE) stream, and the `LiveSync` component calls `router.refresh()` when household data changes so open tabs stay up to date.

## Security and permissions

- **Sessions:** 30-day lifetime. The browser receives a random token in the `httpOnly` cookie `finops_session`; the database stores only its SHA-256 hash.
- **Secure cookies:** `Secure` is set automatically when the request arrives over HTTPS (`x-forwarded-proto`) or when `COOKIE_SECURE=true`, allowing HTTP login on a trusted local network.
- **Passwords:** hashed with bcrypt (cost factor 12). Password changes and new members require at least 8 characters and at most 100 characters.
- **Login rate limiting:** in-memory per-email limiter (8 attempts per 10 minutes; reset on successful login). Suitable for a single instance.
- **Household isolation:** every query and mutation is scoped by the session user's `householdId`.
- **Roles:**
  - `ADMIN` — manages household settings and members in addition to financial data.
  - `MEMBER` — creates and edits financial data, imports statements, and syncs connections.
  - `VIEWER` — read-only access.
- The last remaining administrator cannot be demoted or removed.
- Protected API routes require a valid session, and write endpoints (`import`, `pluggy/link`, `pluggy/sync`) require write permission (`ADMIN` or `MEMBER`).

## Tests

```bash
npm test
```

The suite covers money parsing/formatting, calendar helpers, categorization rules, financial totals, the OFX and CSV adapters, and Pluggy mapping (credit card sign, date preservation, `PENDING` handling, `externalId`, and balances).

## Known limitations

- Local SQLite is intended for a single household on a single server instance; it is not designed for large-scale concurrent multi-tenant workloads.
- File imports are manual, and Pluggy sync is on demand (no scheduled job or webhook handler in the app).
- Meu Pluggy is a personal-use plan (up to 5 bank connections for the same holder), and `GET /v2/items` discovery depends on the application/plan having item listing enabled.
- Pluggy's automatic transaction categorization is a paid feature and is usually `null` on Meu Pluggy; local categorization rules handle this.
- Reconnecting a bank in Meu Pluggy can produce new transaction IDs at the provider; the app does not perform attribute-based reconciliation across reconnects.
- SSE events and rate-limit buckets live in process memory. Running multiple server instances would require an external broker (e.g. Redis) and a shared rate-limit store.
- Switching from SQLite to PostgreSQL requires changing `provider` in `prisma/schema.prisma`, replacing the `better-sqlite3` driver adapter, and regenerating/rebuilding migrations accordingly.

## Roadmap

- Authenticated API ingestion and webhook receivers.
- MCP server for financial agents to query and post transactions.
- Scheduled Open Finance sync and internal transfer reconciliation.
- Goal projections and budget alerts.
- Exportable reports (CSV/PDF) and monthly closing workflows.
