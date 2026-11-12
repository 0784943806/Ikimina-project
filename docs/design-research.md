# Ibimina Design Research and Redesign Plan

## 1. Purpose

This document consolidates the current application audit and the external design research gathered before implementation. It defines the visual direction, shared component strategy, role-specific screen plan, and phased delivery order for the Ibimina redesign.

No application source is changed by this document. Implementation starts only after approval.

## 2. Product and Technical Context

Ibimina is a saving-groups manager with ledger-backed simulated money and AI-assisted monthly reports.

- Frontend: React 19, Vite, React Router 7, React Hook Form, Zod, i18next, Tailwind CSS 4, Lucide React, Recharts.
- Backend: Express 5, Mongoose 8, Zod 4, JWT authentication, Vitest and Supertest.
- Client source: `client/src`.
- Server source: `server/src`.
- Build: `npm.cmd run build` from the repository root.
- Tests: `npm.cmd test` from the repository root; currently 80 passing server tests, including 18 validation tests.
- The redesign must remain JavaScript and JSX only. No TypeScript migration.
- Existing API contracts, route paths, role guards, financial calculations, ledger behavior, idempotency, and validation rules must remain intact.

## 3. Non-Negotiable Constraints

- Preserve all existing functionality and user flows.
- Preserve the English and Kinyarwanda translation system and persistent language selection.
- Keep AI report language independent from the application display language.
- Use real API data. Do not introduce mock financial production data.
- Do not invent features or product claims.
- Do not copy third-party branding, proprietary layouts, or marketing copy.
- Do not introduce a second application or a parallel component framework.
- Keep the approved compact light authentication shell unless the reviewer requests a change.
- Do not replace working financial workflows with visual-only interactions.
- Respect `prefers-reduced-motion`.
- Maintain role separation between members, Group Admins, and Platform Admins.

## 4. Current Application Audit

### 4.1 Routing and access

The route map is centralized in `client/src/App.jsx`:

- Guest routes: `/login`, `/register`.
- Authenticated onboarding: `/onboarding`.
- Member routes: `/`, `/wallet`, `/wallet/topup`, `/wallet/withdraw`, `/transactions`, `/problem-reports`, `/profile`.
- Group routes: `/group`, `/group/contributions`, `/group/compliance`, `/group/members`, `/group/settings`, `/group/pool`, `/group/loans/mine`, `/group/loans/request`, `/group/loans`, `/group/reports`, `/group/reports/new`, `/reports/:reportId`, `/notifications`.
- Platform Admin routes: `/admin`, `/admin/users`, `/admin/groups`, `/admin/groups/:groupId`, `/admin/problem-reports`, `/admin/audit`.
- Fallback: `*` to `NotFoundPage`.

Route access is protected by `RequireAuth`, `GuestOnly`, `RequireGroup`, `RequireGroupAdmin`, `RequirePlatformAdmin`, and `OnboardingGate` in `client/src/components/guards.jsx`.

### 4.2 Shell and navigation

`client/src/components/layout/AppShell.jsx` provides:

- Fixed 256 px white sidebar on desktop.
- Slide-over drawer on mobile.
- Sticky white header with group breadcrumb, notification button, language switcher, wallet chip, and profile link.
- Member navigation plus a separate Group Administration section for Group Admins.
- Separate Platform Administration navigation for Platform Admins.
- Group identity and membership role block in the sidebar footer.
- Logout action.

The shell is structurally sound. The redesign should refine hierarchy, spacing, active states, and mobile behavior rather than replace the navigation model.

### 4.3 Shared UI primitives

`client/src/components/ui.jsx` currently exports:

- `Button` with primary, secondary, success, danger, ghost, and subtle variants.
- `Field`, `Input`, `Textarea`, and `Select`.
- `Card`, `CardHeader`, and `CardBody`.
- `Badge` with semantic status tones.
- `StatCard`.
- `PageHeader`.
- `Spinner`, `PageLoader`, `EmptyState`, and `ErrorState`.
- `Modal`.
- `Pagination`.
- `ProgressBar`.

The primitives already use blue, slate, emerald, amber, and red in a restrained light interface. The redesign should consolidate around the required brand tokens, improve focus and disabled states, and add missing patterns rather than introduce a competing UI library.

### 4.4 Global styles

`client/src/index.css` defines:

- Inter as the sans-serif font.
- Light color scheme.
- Slate-50 page background and slate-900 text.
- Thin scrollbars.
- Blue selection.
- `.focus-ring`.
- `.card`.
- `.table-shell`, `.table-base`, and table variants.
- Auth entry animation and autofill treatment.
- Reduced-motion override.

The CSS layer is intentionally small. Tokenizing the required palette and surface styles here is the lowest-risk path.

### 4.5 Member experience

Member pages audited:

- `DashboardPage.jsx`
- `wallet/WalletPage.jsx`
- `wallet/MoneyPage.jsx`
- `TransactionsPage.jsx`
- `group/ContributionsPage.jsx`
- `loans/MyLoansPage.jsx`
- `loans/LoanRequestPage.jsx`
- `reports/ReportsPage.jsx`
- `reports/ReportDetailPage.jsx`
- `NotificationsPage.jsx`
- `ProblemReportsPage.jsx`
- `ProfilePage.jsx`
- `OnboardingPage.jsx`
- `NotFoundPage.jsx`

Current member dashboard implementation in `client/src/pages/DashboardPage.jsx`:

- Wallet balance hero card with group context.
- Contribution status and pay-now action.
- Three KPI cards for total contributed, outstanding loans, and group pool.
- Contribution and repayment bar chart.
- Group snapshot card.
- Recent transaction table on desktop and stacked list on mobile.
- Uses `formatRwf`, `formatDate`, `formatMonth`, `humanize`, `transactionLabel`, and `idempotencyKey`.

This dashboard is a useful baseline. Its hierarchy and responsive transaction treatment should be retained while the rest of the app catches up.

### 4.6 Group Admin experience

Group Admin pages audited:

- `group/GroupOverviewPage.jsx`
- `group/CompliancePage.jsx`
- `group/MembersPage.jsx`
- `group/GroupSettingsPage.jsx`
- `group/PoolPage.jsx`
- `loans/GroupLoansPage.jsx`
- `reports/ReportGeneratorPage.jsx`

Core admin needs:

- Contribution compliance and overdue follow-up.
- Member status and role management.
- Group profile and settings.
- Pool balance and ledger activity.
- Loan review and approval decisions.
- Monthly report generation and publishing.
- Clear operational status and audit-friendly histories.

### 4.7 Platform Admin experience

Platform Admin pages audited:

- `platform/PlatformDashboardPage.jsx`
- `platform/PlatformUsersPage.jsx`
- `platform/PlatformGroupsPage.jsx`
- `platform/PlatformGroupDetailPage.jsx`
- `platform/PlatformProblemReportsPage.jsx`
- `platform/PlatformAuditPage.jsx`

Core platform needs:

- Cross-group overview metrics.
- User and group lookup with pagination.
- Group detail and operational status.
- Problem-report triage.
- Audit trail visibility.
- Consistent status language across all tables.

### 4.8 Authentication and onboarding

Auth components audited:

- `components/layout/AuthLayout.jsx`
- `components/auth/AuthField.jsx`
- `components/LanguageSwitcher.jsx`
- `pages/auth/LoginPage.jsx`
- `pages/auth/RegisterPage.jsx`

Approved auth characteristics:

- Light, compact split experience.
- Clear Ibimina branding.
- Language switcher available before login.
- Accessible labeled fields, inline validation, password visibility control.
- Animated login/register transition with reduced-motion fallback.
- No dark glassmorphism or oversized marketing panels.

Onboarding is separate from authentication and must remain route-guarded.

### 4.9 Data, formatting, and error behavior

- `client/src/api/client.js` injects the bearer token, normalizes API errors, translates known error codes, dispatches `ibimina:unauthorized`, and exposes `apiData`.
- `client/src/lib/useApi.js` centralizes loading, error, reload, and optional enabled behavior.
- `client/src/context/AuthContext.jsx` exposes user, wallet, membership, group, role flags, login, register, logout, and `refreshProfile`.
- `client/src/utils/format.js` localizes RWF amounts, numbers, dates, month labels, status labels, transaction labels, category labels, and idempotency keys.

The redesign must keep these utilities as the source of truth for displayed financial and localized data.

### 4.10 Internationalization status

- Locales: `client/src/i18n/locales/en.json` and `rw.json`.
- Each locale currently has 29 top-level namespaces and 991 leaf keys.
- No missing or extra leaf keys were found between the two locales.
- Namespaces cover language, common actions, statuses, transaction types, categories, navigation, app shell, auth, onboarding, dashboard, wallet, money, transactions, problem reports, profile, group overview, contributions, compliance, members, settings, pool, loans, reports, notifications, metrics, platform, not-found, and errors.

Redesign work must add keys to both locales in the same change and preserve parity.

## 5. Design Direction

### 5.1 Principle

Build one calm, trustworthy operating surface for community finance: white content surfaces, navy typography, a single blue action color, restrained semantic accents, and highly legible financial data.

### 5.2 Visual identity

- Brand: Ibimina.
- Primary: `#2563EB`.
- Navy text: `#172554`.
- App background: `#F5F7FB`.
- Surface: `#FFFFFF`.
- Secondary text: `#64748B`.
- Border: `#E2E8F0`.
- Success: `#16A34A`.
- Warning: `#D97706`.
- Error: `#DC2626`.
- Font: Inter, with system fallbacks.
- Icons: Lucide, 16-20 px, consistent stroke.
- Radii: small controls 8 px, cards 12-16 px, pills and avatars full.
- Shadows: subtle card elevation only; avoid layered glow effects.
- Motion: short, functional transitions; no decorative looping animation.

### 5.3 Layout rules

- Use a 4/8 px spacing rhythm.
- Keep page headers compact and action-oriented.
- Prefer three-tier hierarchy: page title, section/card title, supporting label.
- Use one primary button per action area.
- Keep secondary actions bordered or ghosted.
- Use semantic badge tones consistently through `statusTone`.
- Align financial figures to the right with tabular numerals.
- Use responsive card grids that collapse cleanly from desktop to tablet to mobile.
- Convert wide tables to stacked records on small screens when row context would be lost.
- Keep forms single-column on mobile and two-column only where labels remain clear.

### 5.4 Data presentation rules

- Always format money through `formatRwf` and dates through `formatDate`/`formatMonth`.
- Preserve RWF as the displayed currency.
- Show operation context: group, period, role, status, and actor where relevant.
- Distinguish inbound and outbound money using both color and sign.
- Use status badges plus readable labels, not color alone.
- Provide loading, empty, error, and retry states for every data surface.
- Use pagination for scalable tables.
- Keep destructive actions confirmation-gated and visually distinct.

### 5.5 Accessibility rules

- Maintain visible keyboard focus on all interactive controls.
- Use semantic labels for icon-only buttons.
- Preserve contrast for small text and status pills.
- Do not rely on hover alone to reveal required information.
- Keep touch targets at least 40 px where practical.
- Respect reduced motion.
- Ensure drawers, modals, and menus can be dismissed predictably.

## 6. External Design Research

### 6.1 Tool availability

- Kage was available and used for reference research.
- Refero and 21st.dev were unavailable during this research pass.
- The current model cannot visually interpret attached screenshots. Kage findings below are based on stored prompts, taxonomy, and design descriptions, not direct screenshot inspection.
- Kage taxonomy currently reports zero stored designs under the `dashboard` design type. Searches for fintech dashboards therefore returned mostly landing pages and marketing surfaces. Those references were adapted for layout language, typography discipline, and card hierarchy rather than copied as application screens.

### 6.2 Useful reference families

The closest useful Kage references fell into these families:

- Modern fintech marketing and product surfaces: strong white space, one saturated accent, product UI shown in clean cards, compact nav, confident typography.
- Payments and wallet products: prominent balance presentation, clear send/receive actions, simple transaction rows, restrained success states.
- Personal finance and spending tools: category breakdowns, progress toward goals, calm charts, readable summaries.
- SaaS analytics and admin tools: structured KPI rows, filters above tables, clear empty states, side navigation with grouped sections.
- Document and AI-assisted tools: input and output side by side, explicit generation state, version/publish actions, readable report panels.

Named references encountered in the research set included Sendinvo, Mercury, Chime, Venmo, Rocket Money, and Mermaid editor patterns. These are directional references only. No branding, copy, or proprietary composition should be reused.

### 6.3 Patterns to adopt

- Single blue accent for primary actions and active navigation.
- White cards on a very light blue-gray canvas.
- High-contrast navy headings with muted slate supporting text.
- Compact KPI rows rather than oversized stat tiles.
- Clear distinction between summary cards and operational tables.
- Sidebar grouping by member versus administration responsibilities.
- Prominent wallet balance with adjacent transfer actions.
- Restrained charts using blue and green only.
- Transaction rows that pair direction, label, date, reference, and amount.
- Report generation screens with clear prompt/input, generation status, preview, and publish path.
- Notification surfaces with unread emphasis and direct navigation to the related entity.

### 6.4 Patterns to avoid

- Dark neon dashboards.
- Excessive gradients or glassmorphism.
- Decorative illustrations inside operational tables.
- Multiple competing accent colors.
- Oversized marketing hero sections inside authenticated screens.
- Dense card mosaics with no task hierarchy.
- Copying another product's exact layout or labels.
- Color-only status communication.
- Tables that remain horizontally cramped on mobile.

## 7. Shared Component Plan

### 7.1 Evolve existing primitives

Keep the current exports and extend them in place:

- `Button`: add consistent icon sizing, focus treatment, and optional full-width use.
- `Field`, `Input`, `Textarea`, `Select`: unify border, focus, error, disabled, and hint states.
- `Card`, `CardHeader`, `CardBody`: standardize header spacing, title hierarchy, and action alignment.
- `Badge`: keep `statusTone` semantics and add optional dot indicator if needed.
- `StatCard`: support compact KPI mode and trend/supporting text.
- `PageHeader`: support breadcrumb slot and responsive action wrapping.
- `Modal`: improve focus handling, scroll containment, and footer layout.
- `Pagination`: preserve API shape and improve responsive labels.
- `ProgressBar`: keep value/max contract and semantic tones.
- `EmptyState` and `ErrorState`: keep current data contracts; align illustration and spacing.

### 7.2 Add only where repetition is proven

Candidate additions:

- `TableShell` wrapper for consistent table framing and scroll behavior.
- `StatusDot` or `Badge` enhancement for semantic status.
- `SectionHeader` for card-level grouping if `CardHeader` is insufficient.
- `ConfirmDialog` built on the existing `Modal`.
- `FormActions` for consistent submit/cancel placement.
- `DataToolbar` for search, filters, and result counts.
- `PageTabs` only if multiple screens already need the same tab behavior.

Do not add a component library or duplicate primitives.

## 8. Role-Based Screen Plan

### 8.1 Application shell

- Refine sidebar spacing and section labels.
- Strengthen active navigation with blue surface and navy text.
- Keep wallet chip and notification count.
- Improve mobile drawer focus and close behavior.
- Keep group context visible without crowding the header.
- Ensure platform navigation does not show member-only wallet controls.

### 8.2 Member experience

Dashboard:
- Keep wallet hero, contribution status, KPI strip, chart, group snapshot, and responsive recent transactions.
- Tighten typography and card spacing around the existing hierarchy.
- Ensure pay-now and wallet shortfall states remain explicit.

Wallet and money movement:
- Make current balance and available actions the first visual anchor.
- Separate top-up and withdrawal forms with clear amount context and validation.
- Show recent wallet activity with reference and date.

Transactions:
- Prioritize search/filter clarity, pagination, and readable amount direction.
- Preserve reference and transaction type context.
- Use mobile stacked rows where table columns would collapse.

Contributions:
- Show current period status, amount, due date, and history.
- Keep pay action and wallet sufficiency feedback visible.
- Use status badges consistently.

Loans:
- Distinguish active, repaid, overdue, and pending states.
- Show principal, outstanding balance, repayment progress, and approval status.
- Keep loan request form explicit about calculated amounts and terms.

Reports:
- Keep report list, detail, and generated-report navigation distinct.
- Treat publish actions as role-gated and confirmation-backed.
- Keep language selection independent from app locale.

Notifications and problem reports:
- Use unread emphasis and direct entity links.
- Keep problem-report submission and history straightforward.
- Avoid decorative noise around operational status.

Profile and onboarding:
- Keep account data and group join/create flows clear.
- Preserve validation and loading states.

### 8.3 Group Admin experience

Group overview:
- Lead with group health, pool balance, contribution compliance, and member count.
- Provide quick entry to overdue follow-up and loan review.

Compliance:
- Make overdue and unpaid members the primary scan target.
- Use period filters, status badges, and member context.
- Keep actions explicit and reversible only where the backend supports it.

Members:
- Use a scalable table with role, status, join date, and action menu.
- Keep role changes and status actions confirmation-aware.

Pool:
- Present balance, inflow/outflow context, and ledger activity.
- Align with wallet transaction visual language.

Loan approvals:
- Make pending decisions the primary queue.
- Show member, amount, purpose, status, and approval history.
- Keep approve/reject actions unambiguous.

Group settings:
- Group profile, contribution rules, and operational settings by section.
- Preserve validation and save feedback.

Report generator:
- Keep input, generation state, preview, and publish flow separate.
- Clarify that the report language is selected independently.
- Show generation errors and retry paths clearly.

### 8.4 Platform Admin experience

Platform dashboard:
- Lead with cross-group totals, active groups, users, and open problem reports.
- Use compact KPI cards and a clear recent-activity area.
- Avoid member wallet controls.

Users and groups:
- Use search, filters, pagination, and consistent status badges.
- Keep detail navigation obvious.
- Preserve role and status labels.

Group detail:
- Summarize group status, pool, members, and compliance.
- Provide platform-level actions without obscuring operational data.

Problem reports:
- Make triage status and assignment context visible.
- Keep resolution actions clear.

Audit:
- Favor dense readable rows, timestamps, actor, action, and entity.
- Use monospace only for identifiers.
- Preserve pagination and filtering.

### 8.5 Authentication and onboarding

- Preserve the compact light auth shell.
- Keep language switching available before authentication.
- Maintain accessible field labels, inline errors, and password controls.
- Keep login and register transitions restrained.
- Keep onboarding visually consistent with the shell but distinct from auth marketing.

## 9. Token and Style Implementation Notes

Recommended CSS token names in `client/src/index.css`:

```css
--color-brand: #2563eb;
--color-navy: #172554;
--color-canvas: #f5f7fb;
--color-surface: #ffffff;
--color-muted: #64748b;
--color-border: #e2e8f0;
--color-success: #16a34a;
--color-warning: #d97706;
--color-error: #dc2626;
```

Implementation should prefer Tailwind utility classes already present in the codebase. Tokens are for repeated semantic use and global surface styles, not a parallel styling system.

Chart guidance:

- Contributions: blue `#2563EB`.
- Repayments: green `#16A34A` or the existing emerald token.
- Grid: `#E2E8F0`.
- Axis text: `#64748B`.
- Tooltip: white surface, 1 px border, 10-12 px radius, 12 px text.

Table guidance:

- Header: light slate surface, uppercase small labels.
- Rows: white, thin dividers, subtle blue-tinted hover.
- Amounts: right aligned, tabular numerals.
- Identifiers: monospace only where they are references or codes.

## 10. Phased Delivery Plan

### Phase A: Foundation

- Tokenize the required palette and surface styles.
- Refine `ui.jsx` primitives and table styles.
- Refine `AppShell` hierarchy, active states, and mobile behavior.
- Keep all route and auth behavior unchanged.
- Verify build and existing tests.

### Phase B: Member experience

- Refine dashboard without changing its data contract.
- Refine wallet, money movement, transactions, contributions, loans, reports, notifications, profile, and problem reports.
- Preserve all API calls, validation, and payment idempotency.
- Verify English and Kinyarwanda keys in both locales.

### Phase C: Group Admin experience

- Refine group overview, compliance, members, settings, pool, loan approvals, and report generation.
- Preserve role-gated actions and financial workflows.
- Verify loading, empty, error, and responsive states.

### Phase D: Platform Admin experience

- Refine platform dashboard, users, groups, group detail, problem reports, and audit.
- Preserve platform-only navigation and permissions.
- Verify table scalability and pagination.

### Phase E: Authentication and onboarding

- Preserve the approved compact auth design.
- Align onboarding with the redesign tokens and components.
- Verify language switching and validation.

### Phase F: Responsive and accessibility pass

- Audit all pages at mobile, tablet, and desktop widths.
- Verify focus order, labels, contrast, touch targets, and reduced motion.
- Run production build and full server test suite.
- Review locale parity and financial formatting.

## 11. Verification Checklist

- `npm.cmd run build` succeeds in `client`.
- `npm.cmd test` succeeds in `server`.
- All routes remain reachable under the correct guards.
- Member, Group Admin, and Platform Admin navigation remains role-correct.
- Wallet, contribution, loan, repayment, pool, and ledger displays use real API data.
- Payment and approval actions still use the existing endpoints and idempotency behavior.
- AI report generation and publishing preserve numeric validation and role permissions.
- Report language remains independent of app language.
- English and Kinyarwanda locale files keep identical leaf-key sets.
- Every data surface has loading, empty, error, and retry behavior where applicable.
- Tables are readable at mobile widths.
- Icon-only controls have accessible labels.
- Reduced-motion preference disables non-essential animation.
- No TypeScript files or parallel component framework are introduced.

## 12. Open Decisions for Approval

- Confirm the dashboard should remain structurally as implemented, with only token and hierarchy refinement.
- Confirm the compact light authentication design should remain unchanged in structure.
- Confirm whether any new shared primitives beyond the candidate list are desired.
- Confirm whether Phase A should be implemented first as a standalone reviewable change.

## 13. Phase A Implementation Status

Completed:

- Added semantic color tokens for brand, navy, canvas, surface, muted text, lines, success, warning, and danger in `client/src/index.css`.
- Updated global body, card, table, focus, and selection styles to use the new tokens.
- Loaded Inter with system fallbacks in `client/index.html`.
- Refined shared primitives in `client/src/components/ui.jsx`, including buttons, fields, inputs, cards, badges, stats, page headers, loading/empty/error states, modals, pagination, and progress bars.
- Updated `Brand` and `LanguageSwitcher` to use the brand tokens.
- Refined `AppShell` surfaces, navigation active states, sidebar footer, header controls, and mobile drawer.
- Added Escape-to-close, body scroll lock, dialog semantics, and expanded accessibility attributes to the mobile navigation drawer.
- Aligned chart grid, axis, tooltip, and series colors with the design palette.
- Added `appShell.navigation` to both locale files.

Verification:

- `npm.cmd run build` passed.
- `npm.cmd test` passed with 6 test files and 80 tests.
- Locale parity: 967 leaf keys in English and 967 in Kinyarwanda, with no missing or extra keys.
- No route, API, authentication, authorization, or financial workflow behavior was changed.

## 14. Phase B Member Dashboard Status

Completed and approved:

- Reframed the dashboard around a wallet hero with responsive quick actions, current contribution status, KPI summaries, group context, a six-month activity chart, and recent ledger activity.
- Removed quick-action label truncation and tuned responsive widths, gaps, icon sizing, and typography so all labels remain complete on desktop and mobile.
- Moved the six-month contribution and repayment totals into the chart header, removed the redundant chart legend and summary block, and enlarged the plotting area.
- Added explicit zero-activity treatment in the chart header and tooltip, plus a full empty state when both series are zero.
- Preserved the existing `GET /dashboard/me` contract and all financial values.

Verification:

- `npm.cmd run build` passed.
- `npm.cmd test` passed with 6 test files and 80 tests.
- Locale parity at dashboard completion: 973 leaf keys in English and 973 in Kinyarwanda, with no missing or extra keys.
- Desktop and mobile captures verified with no console errors or horizontal overflow; quick-action labels report no overflow.
- Screenshots: `docs/screenshots/dashboard-desktop.png` and `docs/screenshots/dashboard-mobile.png`.

## 15. Phase B Wallet and Transactions Status

Completed, awaiting review:

- Rebuilt the wallet overview around a prominent available-balance hero, simulated-funds status, ledger reconciliation indicator, money-in/money-out summary, and responsive recent-activity list.
- Reworked top-up and withdrawal into a focused form plus wallet summary sidebar, with quick amounts, live before/after balance preview, and the existing validation and idempotent submission behavior preserved.
- Rebuilt transactions with personal/group scope, type and reference filters, entry counts, a desktop table, mobile stacked rows, keyboard-accessible detail opening, and a ledger-entry detail modal.
- Introduced shared transaction-type icons and localized account labels for external, wallet, and group-pool ledger accounts.
- Added bilingual labels for the new wallet, money, transaction, account, and status surfaces.

Verification:

- `npm.cmd run build` passed.
- `npm.cmd test` passed with 6 test files and 80 tests.
- Locale parity: 991 leaf keys in English and 991 in Kinyarwanda, with no missing or extra keys.
- English and Kinyarwanda mobile checks reported no horizontal overflow, no overflowing controls, and no raw translation keys.
- Withdrawal over-balance validation disables submit and shows the localized error as expected.
- Desktop and mobile captures produced no console errors or horizontal overflow.
- Screenshots: `docs/screenshots/wallet-desktop.png`, `docs/screenshots/wallet-mobile.png`, `docs/screenshots/wallet-topup-desktop.png`, `docs/screenshots/wallet-topup-mobile.png`, `docs/screenshots/transactions-desktop.png`, `docs/screenshots/transactions-mobile.png`, and `docs/screenshots/transactions-detail-desktop.png`.
