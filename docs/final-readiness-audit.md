# Ibimina MVP Final Readiness Audit

Audit started: 2026-11-10

Status vocabulary: `COMPLETE`, `PARTIAL`, `FAILED`, `NOT IMPLEMENTED`, `NOT VERIFIED`.

This is a living document. A feature is `COMPLETE` only after source review, automated coverage, and the required runtime or browser verification have passed. Existing code or a passing test in one area is not proof that every required rule is covered.

## Executive summary

The repository contains the main MVP architecture: JWT authentication, multiple group memberships per account, simulated ledger-backed wallets, contributions, loan approval and repayment, monthly reports, Gemini validation, report publication, notifications, platform administration, audit logs, and MongoDB transactions.

The critical and high findings from the first pass have been addressed in source and covered by automated tests: final loan approval revalidates membership under a transaction, all financial reporting is ledger-derived and reversal-aware, report provenance distinguishes AI from manual authorship, personal transaction history ignores cross-user overrides, the demo seed is isolated, `.env.example` contains placeholders only, and reversal/admin writes are transactional. This pass additionally closed four concurrency/correctness gaps: concurrent loan requests can no longer create multiple open loans, idempotency keys cannot be replayed across different financial operations, leave/remove/demote paths now lock the group so concurrent admin changes cannot remove the last administrator, and members who left can rejoin the same group. This pass also enables multiple group memberships per account: the legacy single-active-group index and gate are removed, session/profile responses expose all memberships, the client can switch groups, and dashboards, contributions, loans, approvals, repayments, and personal transaction history are scoped to the selected group with regression coverage. Remaining work is session revocation, live-provider and hosted-deployment verification, payment-provider integration, and final browser evidence.

## Requirement matrix

| Area | Status | Evidence / gap |
| --- | --- | --- |
| Registration, login, JWT, password policy | `PARTIAL` | Implemented and covered by tests; registration responsive layout was corrected and visually verified in six viewports. Tokens are stored in `localStorage`, expire after `7d`, and cannot be revoked server-side; logout is client-only. Full fresh-browser auth E2E remains to be rerun. |
| Multiple groups per account; create/join/leave/remove/promote/demote | `COMPLETE` | A user may hold active memberships in multiple groups, with at most one membership per `{user, group}`. Group creation is transactional, join/rejoin is a single atomic upsert, and duplicate active joins return `409 ALREADY_IN_GROUP`. Leave/remove/demote lock the group so last-admin checks cannot race. Concurrent demotion, rejoin, and a three-group role/leave/rejoin scenario are tested. |
| Per-group authorization and financial isolation | `COMPLETE` | Dashboard, contributions, loans, approvals, repayments, and personal transaction history reject non-members and cross-group operations. Selected-group dashboards and transaction history are scoped by `groupId`; a multi-group test verifies roles, totals, approvals, and repayments do not leak between groups. |
| Simulated wallet top-up/withdraw and idempotency | `COMPLETE` | Ledger-backed, atomic, tested for overdraw, replay, concurrent withdrawals, and idempotency-key reuse across different operations. |
| Contributions and compliance | `COMPLETE` | Atomic and duplicate-safe. Active compliance, lifetime totals, member status, overview, and dashboards net reversing entries; a reversed contribution is unpaid with zero totals in tests. |
| Two-admin loan approval, self/cross-group/duplicate rejection | `COMPLETE` | Final approval revalidates the borrower as an active group member under a transaction; self, duplicate, non-admin, and cross-group decisions are rejected. Rejection, sole-admin, membership-removal, and duplicate cases are tested. |
| Loan policy limits, pool limits, payout exactly once | `COMPLETE` | Request limits and payout status CAS exist. A unique partial index permits one open loan per member per group, and concurrent submissions are tested to produce `201` plus `409 OPEN_LOAN_EXISTS`. Pool rollback and concurrent final approvals that disburse exactly once are tested. |
| Ledger immutability, idempotency, reversals, reconciliation | `PARTIAL` | Immutable model guards, compensating entries, operation-scoped idempotency, a unique partial `reversalOf` index, and a reconciliation script exist; reversals and idempotency-key reuse are covered by tests. The reconciliation script has not been run against the isolated demo database yet. |
| Monthly financial metrics | `COMPLETE` | Month boundaries and ledger totals exist. Contributions, paid members, behind members, new loans, repayments, and outstanding totals net reversals; reversed-contribution metrics are asserted in tests. |
| Gemini-only report generation and strict numeric validation | `PARTIAL` | Backend metrics first, structured JSON, reporting-period masking, provider errors, and fallback exist with substantial tests. Live-provider verification is still required where credentials are available. |
| Manual vs AI report provenance | `COMPLETE` | Reports store `source` (`ai` or `manual`) with the matching disclaimer; the controller, validator, serializer, and client payload agree. AI and manual provenance are tested. |
| Draft save/edit, publication, member visibility | `COMPLETE` | Drafts, final revalidation, one-time publication, and notifications exist. Publication authorization, member visibility, edit-after-publish rejection, and concurrent publication are tested. |
| Notifications | `COMPLETE` | Active-member fan-out and unique recipient/report/type index exist; read state and exactly-once publication fan-out are tested. Notifications are user-scoped and intentionally not filtered by the selected group. |
| Platform admin dashboard, users, groups, ledger, problem reports, audit | `COMPLETE` | Main endpoints and audit records exist. Freeze/block state updates and audit writes share a transaction, and admin behavior is tested. |
| Transaction history authorization | `COMPLETE` | `GET /api/v1/transactions/me` is scoped to the authenticated user; a test confirms a `userId` override cannot return another user's entries. Optional `groupId` requires active membership and scopes results to that group; cross-group access is rejected and tested. |
| Secret hygiene and environment safety | `COMPLETE` | `server/.env.example` contains placeholders only. Any previously committed credential must still be rotated because it was exposed. |
| Demo seed safety | `COMPLETE` | `seedDemo.js` requires `DEMO_MONGODB_URI`, rejects a database not named `ibimina_demo`, rejects a URI identical to `MONGODB_URI`, and verifies the connected database name before deleting anything. |
| Responsive UI | `PARTIAL` | Registration flow verified at `360x800`, `390x844`, `768x1024`, `1024x768`, `1280`, and `1440`. Group, loan, report, wallet, and platform pages still need final viewport and interaction verification. |
| Automated server tests | `COMPLETE` | 8 files / 106 tests passing, including loan negative/concurrency/rollback, open-loan uniqueness, idempotency operation scoping, last-admin concurrency, rejoin, multi-group roles and financial isolation, reversal, provenance, privacy, and publication concurrency scenarios. |
| Automated client tests | `PARTIAL` | 4 files / 26 tests passing. Critical page flows and browser E2E are not covered. |
| Isolated demo and hosted deployment | `NOT VERIFIED` | Demo must run against a separate database. The seed guards are implemented but the isolated demo run and hosted deployment still lack evidence. |
| README and final report | `PARTIAL` | README documents the isolated demo URI, multi-group migration/switcher, group-scoped finances, and reversal/provenance behavior. It still cannot substitute for deployment and browser evidence. |

## Findings addressed in this pass

1. `server/.env.example` no longer exposes a real MongoDB credential or default admin password.
2. `GET /api/v1/transactions/me?userId=<other-user>` no longer overrides the authenticated user's scope.
3. `seedDemo.js` refuses to touch the primary database and requires an isolated `ibimina_demo` URI.
4. Manual reports are stored with `source: 'manual'` and the manual disclaimer; AI drafts store `source: 'ai'`.
5. Final loan approval revalidates borrower membership and locks the pending loan inside a transaction.
6. Reversed contributions are excluded from eligibility, dashboards, compliance, overview, and monthly metrics.
7. Reversed repayments restore loan status and outstanding balance through reconciliation.
8. Reversal idempotency is backed by a unique partial index on `reversalOf`.
9. Group creation and initial admin membership commit in one transaction.
10. Freeze/block state changes and their audit records commit in one transaction.
11. Concurrent loan requests are constrained by a unique partial `one_open_loan_per_member_group` index and return `409 OPEN_LOAN_EXISTS` instead of creating multiple open loans.
12. Idempotency records are scoped by operation; reusing a key for a different financial operation returns `409 IDEMPOTENCY_KEY_REUSED` instead of replaying an unrelated result.
13. Leave, remove, and demote now lock the group inside a transaction, so concurrent admin changes cannot remove the last administrator.
14. A member who left or was removed can rejoin the same group without violating the unique membership index; the existing membership is reactivated as a regular member.
15. The legacy `one_active_group_per_user` index and single-group gate are removed. Multiple active memberships are allowed while `{user, group}` remains unique; a migration script drops the legacy index on existing databases.
16. Session and `/groups/mine` responses expose all memberships. The client persists a selected group and provides an app-shell switcher plus an add-group route.
17. Dashboard, contribution, loan, approval, repayment, and personal transaction queries verify active membership for the requested group. Multi-group tests cover roles, totals, cross-group denial, leave/rejoin, duplicate joins, loans, approvals, and repayments.

## Remaining findings

- Access tokens cannot be revoked server-side. Logout only removes the client token, and password changes do not invalidate existing `7d` JWTs.
- Reversing a loan payout leaves the loan's debt in place; the intended business treatment of a reversed payout is not specified or implemented.
- The reconciliation script and demo seed guards have source review and unit-level coverage only; neither has been executed against the isolated demo database in this audit.
- Idempotency keys are scoped by operation but not bound to the request payload; the same key with a different amount for the same operation replays the original result.
- Report `source` is an admin-selected label, not cryptographic proof that prose came from AI or a human.
- User creation and wallet creation are separate writes; a wallet-creation failure can leave an account without a wallet.
- Frozen groups reject pool movements, so reversing a group transaction while frozen requires unfreezing the group first.
- Existing deployments must run `npm.cmd run migrate:multi-group`; without it, the legacy index continues to block a second active membership.
- The platform admin user list API returns all memberships, but the main admin table still displays the first membership as the primary group.
- Notifications are user-scoped; they are not filtered by the selected group.

## Test evidence

- `npm.cmd --prefix server test`: 8 files / 106 tests passed.
- `npm.cmd --prefix client test`: 4 files / 26 tests passed.
- `npm.cmd run build`: passed.
- Targeted `npx.cmd vitest run tests/groups.test.js` after the rejoin fix: 3 tests passed.
- Targeted `npx.cmd vitest run tests/multiGroup.test.js`: 3 tests passed.
- Locale JSON validation: `client/src/i18n/locales/en.json` and `rw.json` parse successfully.
- Registration screenshots, layout metrics, and token-based registration verification are recorded in `docs/visual-audit.md` section 14.6.

## Required verification still outstanding

- Five consecutive reporting months in English and Kinyarwanda using deterministic mocked Gemini (covered by tests) plus a real Gemini check when a key is available.
- Provider failures against the live provider: invalid key, quota/billing, rate limit, timeout, malformed JSON, blocked content, truncation.
- Full responsive and browser interaction pass, including both languages, the multi-group switcher/add-group flow, and console/network errors.
- Isolated demo run on `ibimina_demo`, including the multi-group migration, reconciliation, and no primary-database mutation.
- Deployment instructions, environment template, API health, and client-to-API configuration on a host.

## Honest limitations

- No live hosted deployment has been verified yet.
- No real payment provider is integrated; all money is simulated by design.
- Reversing a loan payout does not cancel the borrower's debt; the product must decide whether it should.
- Gemini output remains advisory; backend figures are authoritative and admins must review prose.
- A human must perform the final visual sign-off because automated layout metrics cannot certify aesthetics.

## Readiness verdict

- **Demo-ready: yes.** The core flows are implemented, ledger-backed, tested, and suitable for a controlled demonstration with simulated money clearly disclosed.
- **Pilot-ready: conditional.** Suitable only for a closed, non-monetary UX/process pilot. A real savings pilot is blocked by simulated funds, absent payment rails, and non-revocable access tokens.
- **Production-ready: no.** Production requires real payment-provider integration, server-side session revocation, hosted-deployment verification, live AI-provider verification, backup/restore procedures, and completion of the outstanding browser and isolated-demo checks.
