# Ibimina Savings Groups Manager

A full-stack management app for Rwandan *ibimina* savings groups. One account can belong to multiple groups, with independent roles, contributions, loans, dashboards, and reports per group. Members track simulated wallets, group compliance, problem reports, and AI-assisted monthly reports in English or Kinyarwanda.

> **Simulated money only.** Balances are ledger-backed internal numbers. This project does not connect to MTN MoMo, Airtel Money, banks, or any payment provider.

## Stack

- **Server:** Node.js, Express 5, Mongoose 8, MongoDB transactions, JWT auth, Zod, Vitest + Supertest.
- **Client:** React 19, Vite 8, React Router 7, Tailwind CSS 4, React Hook Form, Recharts, Axios.
- **Reports:** Google Gemini (`@google/genai`) with strict server-side numeric validation, or a verified-metrics/manual fallback.

## Project layout

```text
.
├── client/                 React SPA
├── server/
│   ├── src/
│   │   ├── config/         env + database connection
│   │   ├── controllers/    HTTP request handlers
│   │   ├── middleware/     auth, errors, validation, rate limits
│   │   ├── models/         Mongoose models and indexes
│   │   ├── routes/         /api/v1 routes
│   │   ├── scripts/        demo seed, platform admin, reconciliation
│   │   ├── services/       ledger, contributions, loans, reports, groups
│   │   └── utils/
│   └── tests/              integration tests
├── package.json            root convenience scripts
└── server/.env.example     environment template
```

## Prerequisites

- Node.js 20+ and npm.
- A MongoDB deployment that supports transactions: **MongoDB Atlas** or a replica set.
- A standalone local `mongod` does **not** support transactions and will fail on financial operations.

## Setup

1. Configure the server:

   ```powershell
   Copy-Item server\.env.example server\.env
   ```

   Set `MONGODB_URI` and a `JWT_SECRET` of at least 24 characters. Atlas connection strings work as-is. For a local single-node replica set, use a URI such as `mongodb://127.0.0.1:27017/ibimina?replicaSet=rs0`.

2. Install dependencies:

   ```powershell
   npm.cmd run install:all
   ```

   On Windows PowerShell, use `npm.cmd`/`npx.cmd` if script execution policy blocks `npm.ps1`.

3. Existing databases upgraded from the single-group version only: remove the legacy `one_active_group_per_user` index:

   ```powershell
   npm.cmd run migrate:multi-group
   ```

   Fresh databases do not need this step.

4. Create demo data and a platform admin:

   ```powershell
   npm.cmd run seed:demo
   npm.cmd run seed:admin
   ```

   `seed:demo` requires `DEMO_MONGODB_URI`, refuses to run unless the database name is exactly `ibimina_demo`, and refuses a URI identical to `MONGODB_URI`. It prints the demo password once; set `DEMO_PASSWORD` in `server/.env` to choose it yourself. It is safe to rerun: previous demo records are removed first.

5. Start the API and client in two terminals:

   ```powershell
   npm.cmd run dev:server
   npm.cmd run dev:client
   ```

   API: `http://localhost:4000` · Client: `http://localhost:5173` · Vite proxies `/api` to the server.

## Environment variables

Required:

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB connection string with transaction support |
| `JWT_SECRET` | Signing secret, minimum 24 characters |

Common optional variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4000` | API port |
| `CLIENT_URL` | `http://localhost:5173` | Allowed CORS origin |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `ADMIN_NAME` / `ADMIN_EMAIL` / `ADMIN_PASSWORD` | empty | Used by `seed:admin` |
| `AI_PROVIDER` | `gemini` | Active provider (`gemini` or optional `openai`); `mock` forces fallback |
| `GEMINI_API_KEY` | empty | Enables Gemini drafts when set; never exposed to the client |
| `AI_MODEL` | `gemini-3.5-flash-lite` | Gemini Free Tier model |
| `AI_TIMEOUT_MS` | `45000` | AI request timeout |
| `AI_API_KEY` | empty | Optional OpenAI key, used only when `AI_PROVIDER=openai` |
| `AI_BASE_URL` | `https://api.openai.com/v1` | Optional OpenAI-compatible endpoint |
| `DEMO_MONGODB_URI` | empty | Required by `seed:demo`; must target an isolated `ibimina_demo` database |
| `DEMO_PASSWORD` | random | Demo account password |

Client override (optional): `VITE_API_URL` in `client/.env` changes the API base from `/api/v1` to an absolute URL.

## Demo accounts

After `seed:demo`, all accounts use the printed demo password:

| Email | Role |
| --- | --- |
| `demo.alice@example.com` | Group admin |
| `demo.bob@example.com` | Group admin |
| `demo.claudia@example.com` | Member |
| `demo.david@example.com` | Member (behind on contributions) |
| `demo.platform@example.com` | Platform admin |

Group: **Umoja Savings Group**, invite code `UMOJA1`.

## Multiple groups per account

- A registered account can create or join additional groups with the same email and password. Use **Add group** in the app shell, or `/onboarding?add=1`.
- The account switcher in the app shell changes the selected group. The choice is stored locally in `ibimina.activeGroupId`.
- Roles, contributions, compliance, loans, approvals, repayments, dashboards, reports, and personal transaction history are scoped to the selected group.
- A member may hold different roles in different groups. Cross-group loan approvals and member operations are rejected.
- The wallet remains one global simulated balance per user; group pool balances and group financial records stay separate.
- Notifications remain user-scoped and are not filtered by the selected group.

## Money and ledger rules

- Amounts are whole RWF integers; no decimals.
- `Wallet.balance` and `Group.poolBalance` are cached values updated atomically with immutable `LedgerTransaction` records inside MongoDB transactions.
- Top-ups, withdrawals, contributions, loan payouts, and repayments all create ledger entries.
- Financial writes accept an `Idempotency-Key` header or `idempotencyKey` body field. Repeated requests within 24 hours return the original result.
- Reversals create compensating ledger entries instead of editing history. Feature-flag models block direct `LedgerTransaction` mutations outside sanctioned paths.
- Run `npm.cmd run reconcile` to compare cached balances with the ledger.

Known behavior: reversing a contribution does not delete the original `Contribution` record. The member may remain marked as having paid that period; the ledger and balances are corrected.

## Loans

- Members request loans limited by `maxLoanMultiplier × own contributions` and group liquidity.
- Two distinct group admins must approve. Self-approval and duplicate decisions are rejected.
- On final approval, the principal is paid from the pool to the member's wallet.
- Flat interest is computed upfront from the group rate and term; repayment is principal plus interest.
- Overdue loans are refreshed on reads and can be marked overdue by admins.

## AI monthly reports

Gemini turns verified figures into English or Kinyarwanda prose. It never calculates or approves money.

### Gemini setup (Free Tier)

1. Open <https://aistudio.google.com/apikey> and create a free API key.
2. Add it to `server/.env`:

   ```text
   AI_PROVIDER=gemini
   GEMINI_API_KEY=your-key-here
   AI_MODEL=gemini-3.5-flash-lite
   AI_TIMEOUT_MS=45000
   ```

3. The key is read only by the Node server. It is never included in API responses or the React bundle.
4. Check the real connection without printing the key:

   ```powershell
   npm.cmd run test:gemini --prefix server
   ```

### How reports stay safe

1. The server calculates authoritative metrics first using `Africa/Kigali` month boundaries.
2. Gemini receives only the reporting month, language, and aggregated monthly metrics. Member names, emails, wallets, tokens, individual histories, and ledger records are never sent.
3. Gemini is called with `temperature: 0.2`, a structured JSON response schema, and a bounded output token limit.
4. The server parses and validates the title, report text, and `numbers_used`. Every numeric claim must match a backend-calculated metric; invented figures reject the draft.
5. If Gemini is unavailable, invalid, rate-limited, over quota, or unconfigured, the client still receives verified metrics and the manual-writing fallback plus a safe error code.
6. Admins can edit a saved report. Edited text is revalidated against the saved metrics before saving.

### Free Tier privacy note

Google may use Free Tier API data to improve its products. The prompt is deliberately minimal and excludes personal or ledger-level data.

## Tests and build

```powershell
npm.cmd run test
npm.cmd run build
```

Tests use `mongodb-memory-server` with a single-node replica set, so they do not need a local MongoDB installation. They cover registration, wallet flows, contributions, loan approval/repayment/reversal, idempotency, reports, group membership, leaving and rejoining, multi-group roles, and per-group financial isolation.

## API overview

Base path: `/api/v1`. All routes except registration/login/health require `Authorization: Bearer <token>`.

- `auth`: register, login, logout, me
- `wallet`: balance, top-up, withdraw, transactions
- `groups`: create, join, mine (including all memberships), overview, dashboard, members, rules, invite code, leave membership, pool
- `contributions`: current status, pay, history, compliance
- `loans`: eligibility, request, mine, group loans, approvals/decisions, repayments
- `monthly-reports`: list, generate, save, detail, update
- `problem-reports`: submit and list own/group reports
- `admin`: platform dashboard, users, groups, ledger, problem reports, audit trail, reversal

## Security notes

- Passwords are hashed with bcrypt; JWTs expire; role checks are enforced server-side.
- Helmet, CORS allow-listing, rate limiting, Zod validation, and centralized error handling are enabled.
- This is an MVP. Before production, add email verification/password reset, MFA for platform admins, backup/monitoring, automated end-to-end tests, and a formal security review.

## Limitations

- No real money, mobile-money, bank, SMS, or email integrations.
- Notifications and the wallet balance are global to the user, not scoped to the selected group.
- No self-service password reset or email verification.
- AI output quality is not certified; numbers are validated, but prose should be reviewed by an admin.
- No automated browser E2E suite is included yet. Client routes are lazy-loaded and split into per-page chunks.
