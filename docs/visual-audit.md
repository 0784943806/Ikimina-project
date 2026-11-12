# Ibimina Visual Audit and Imagery Plan

Date: 2026-11-09  
Status: Phase 1 implemented; registration layout corrected and verified; awaiting human visual review  
Owner: Frontend  
Scope: Client visual identity, local SVG imagery, shared media components

## 1. Purpose

This document records the visual audit of the existing Ibimina client, the approved imagery direction, the shared component specifications, the local asset manifest, and the phased delivery plan.

It is the reference for the first visual phase only. Later phases remain blocked until this phase is reviewed and approved.

## 2. Review method and limitation

The audit was performed by inspecting the client route tree, JSX, shared UI primitives, CSS tokens, and the server models/routes involved in identity and storage.

The reviewer environment for this audit could not render image input. The PNG files in `docs/screenshots/` were therefore not visually inspected pixel by pixel. All observations below are based on source structure, class names, component composition, and data contracts. New screenshots produced during implementation are captured for human review and are referenced in the implementation log.

## 3. Product and technical context

- Product: saving-groups manager with ledger-backed simulated money and AI-assisted monthly reports.
- Client: React 19, Vite 8, React Router 7, React Hook Form, Zod, i18next, Tailwind CSS 4, Lucide React, Recharts.
- Server: Express 5, Mongoose 8, Zod 4, JWT authentication, Vitest and Supertest.
- Client source: `client/src`.
- Server source: `server/src`.
- Build command: `npm.cmd run build` from the repository root.
- Test command: `npm.cmd test` from the repository root.
- Existing client tests: `client/src/components/LogoutButton.test.jsx`, `client/src/lib/validation.test.js`.
- Languages: English and Kinyarwanda, persisted through the existing language switcher.
- Money is simulated. No payment provider is integrated.

## 4. Approved constraints

- Preserve all existing functionality, routes, role guards, API contracts, authentication, ledger and financial calculations, report generation, report validation, and report publishing.
- Preserve English and Kinyarwanda translations. New keys are allowed; existing values are not changed unnecessarily.
- Keep the light theme, white surfaces, blue primary actions, navy headings, Inter typography, and existing design tokens.
- Use local, optimized SVG assets. No random external image URLs and no paid image services.
- Do not add image uploads, Cloudinary, S3, Multer, or any image-storage backend in this phase.
- Do not expose private media publicly. No media pipeline is introduced in this phase.
- Use real data. Do not invent members, testimonials, financial figures, or report content.
- No stock photography in reports or financial pages.
- Avoid decorative images on data-heavy financial surfaces where they would compete with the ledger.
- Respect `prefers-reduced-motion`.
- Keep the authentication form dimensions and compact height unchanged. The welcome illustration must fit inside the current panel without scrolling.
- Document every new asset and shared component.

## 5. Current design system

Tokens are defined in `client/src/index.css`:

| Token | Value | Use |
| --- | --- | --- |
| `brand` | `#2563eb` | Primary actions, active states |
| `brand-strong` | `#1d4ed8` | Primary hover, strong accents |
| `brand-soft` | `#eff6ff` | Soft blue surfaces |
| `brand-border` | `#bfdbfe` | Blue borders and illustration linework |
| `navy` | `#172554` | Headings and primary text |
| `canvas` | `#f5f7fb` | Application background |
| `surface` | `#ffffff` | Cards and panels |
| `muted` | `#64748b` | Secondary text |
| `muted-soft` | `#94a3b8` | Tertiary text |
| `line` | `#e2e8f0` | Default borders |
| `line-soft` | `#f1f5f9` | Subtle dividers |
| `success` / `success-strong` | `#16a34a` / `#15803d` | Positive states |
| `warning` / `warning-strong` | `#d97706` / `#b45309` | Pending and caution states |
| `danger` / `danger-strong` | `#dc2626` / `#b91c1c` | Negative and destructive states |

Shared primitives live in `client/src/components/ui.jsx`: `Button`, `Field`, `Input`, `Textarea`, `Select`, `Card`, `CardHeader`, `CardBody`, `StatCard`, `PageHeader`, `Spinner`, `PageLoader`, `EmptyState`, `ErrorState`, `Modal`, `Pagination`, `ProgressBar`, `Badge`.

The base design is coherent, but visually generic. The system is strong enough to extend; it does not need replacement.

## 6. Visual findings

### 6.1 Repetition and anonymity

1. All entity types are represented by Lucide glyphs or single-letter circles:
   - Group: `Landmark` or `Building2` icon.
   - Member: first letter of name in a circle.
   - Report: `FileBarChart` icon.
2. `EmptyState` renders the same grey ring and centered Lucide icon in 21 call sites. Several call sites omit the `icon` prop, so they fall back to `Inbox`, which is unrelated to the context.
3. Authentication and onboarding show no human or community context. The auth welcome panel is an 80px rounded tile with a `Wallet` icon (`client/src/components/layout/AuthLayout.jsx:59`).
4. Report surfaces look like administrative tables: a blue notice banner, identical report tiles, plain text, a metrics table, and a disclaimer. Nothing visually signals a monthly group artifact or a verified ledger report.
5. Platform administration pages are tables only. This is appropriate for dense admin work and should remain restrained.

### 6.2 Token drift

Several older pages use default Tailwind palette classes instead of the project tokens:

- `client/src/pages/group/GroupOverviewPage.jsx` uses `text-blue-600`, `bg-blue-50`, `text-slate-900`, and similar classes.
- `client/src/pages/group/MembersPage.jsx` uses `bg-blue-100 text-blue-700`.
- `client/src/pages/group/GroupSettingsPage.jsx` uses `border-blue-200 bg-blue-50` and `text-blue-600`.
- `client/src/pages/ProfilePage.jsx` uses `bg-blue-100 text-blue-700`.

New code must use tokens. Existing drift should be corrected only when the relevant page is touched in its approved phase.

### 6.3 Image and media state

- `client/public` exists but is empty.
- No `client/src/assets` directory exists.
- No SVG, PNG, JPG, or WebP files exist in `client` outside dependencies.
- New assets will live in `client/src/assets/illustrations/` and be imported through Vite so they are hashed and cached.
- All assets are hand-authored SVG with explicit dimensions and no external references.

### 6.4 Backend identity and storage state

- `server/src/models/User.js` has no avatar or image field.
- `server/src/models/Group.js` has no logo or image field.
- `server/src/utils/serialize.js` exposes no image URLs.
- `server/src/validators/schemas.js` defines the profile contract used by `PATCH /api/v1/auth/me`; adding an avatar would change that contract.
- No `multer`, `sharp`, S3, Cloudinary, or static upload serving exists.
- JSON body limit is 100kb in `server/src/app.js`.
- Conclusion: real uploads are out of scope and would require a separate approved backend module.

## 7. Page-by-page imagery placements

| Surface | File and anchor | Planned treatment | Phase |
| --- | --- | --- | --- |
| Auth welcome panel | `client/src/components/layout/AuthLayout.jsx:59` | Replace the 80px icon tile with the community/ledger illustration | 1 |
| Onboarding header | `client/src/pages/OnboardingPage.jsx:89` | Add a create/join illustration beside the heading | 2 |
| Dashboard group card | `client/src/pages/DashboardPage.jsx:259` | Group emblem, name, status | 2 |
| Group overview header | `client/src/pages/group/GroupOverviewPage.jsx:33` | Identity strip with emblem, name, status and role | 2 |
| Group settings header | `client/src/pages/group/GroupSettingsPage.jsx:165` | Same identity strip | 2 |
| App shell group block | `client/src/components/layout/AppShell.jsx:142` | Small emblem beside the group name | 2 |
| Member directory | `client/src/pages/group/MembersPage.jsx:71` | Avatar with initials fallback | 2 |
| Profile | `client/src/pages/ProfilePage.jsx:121` | Larger avatar with initials fallback | 2 |
| Header and sidebar user | `client/src/components/layout/AppShell.jsx:151`, `236` | Shared avatar | 2 |
| Empty states | `client/src/components/ui.jsx:152` | Optional purpose-designed illustration, icon fallback retained | 3 |
| Report list | `client/src/pages/reports/ReportsPage.jsx:35` | Small report motif; preserve text notice | 4 |
| Report detail | `client/src/pages/reports/ReportDetailPage.jsx:79` | Restrained masthead and verified seal; no stock photos | 4 |
| Not found | `client/src/pages/NotFoundPage.jsx:14` | Single 404 illustration | 2 |

The requested "Group Admin dashboard" is `GroupOverviewPage` at `/group`. There is no separate group-admin dashboard route.

Do not add decorative imagery to the wallet, transaction ledger, pool ledger, loan approval table, compliance table, or platform tables beyond the shared empty-state treatment.

## 8. Approved visual direction

- Flat geometric illustration, 2-4px navy linework, blue fills, restrained amber accents.
- Subtle Rwandan community-savings inspiration: circular saving groups, shared ledgers, geometric motif rhythms.
- No faces, no stock photography, no gradients, no 3D, no emoji, no fake screenshots, no flags.
- Consistent proportions: community scenes at 4:3, empty-state art at 4:3, small motifs square.
- Decorative art must not carry information that is absent from the adjacent text.
- Informative art receives translated alt text. Decorative art receives empty alt and is hidden from assistive technology.
- New colors must come from existing tokens. SVG hard-coded values are limited to token hex values and opacity variants of those values.

## 9. Shared component specifications

### 9.1 `Illustration`

Path: `client/src/components/media/Illustration.jsx`

Purpose: single, documented entry point for local illustration assets.

Props:

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `name` | string | required | Registry key, for example `authCommunity` |
| `alt` | string | `''` | Translated alternative text |
| `decorative` | boolean | `false` | Forces empty alt and presentation role |
| `className` | string | `''` | Layout and sizing classes |
| `width` | number | asset width | Intrinsic width for layout stability |
| `height` | number | asset height | Intrinsic height for layout stability |
| `loading` | string | `'lazy'` | Native loading behavior |
| `fetchPriority` | string | `'auto'` | Native fetch priority |
| `sizes` | string | undefined | Optional responsive sizes |

Behavior:

- Looks up the asset in a local registry.
- Renders an `<img>` with `decoding="async"`, explicit dimensions, and `draggable="false"`.
- Returns `null` for an unknown name and warns in development.
- Does not fetch remote URLs.

### 9.2 `Avatar`

Path: `client/src/components/media/Avatar.jsx`

Purpose: member identity with optional future photo and deterministic initials fallback.

Props:

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `name` | string | required | Full display name |
| `src` | string | undefined | Optional future photo URL |
| `alt` | string | `''` | Optional accessible label; empty means decorative |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg' \| 'xl'` | `'md'` | Preset dimensions |
| `className` | string | `''` | Additional classes |

Behavior:

- Derives up to two initials from the name.
- Uses a deterministic token-based tone from the name hash.
- Renders initials when `src` is absent or fails to load.
- Uses `object-cover` and a circular mask for photos.
- Keeps avatars decorative by default because names are normally adjacent in the UI.
- Does not upload, crop, transform, or store images.

### 9.3 `GroupEmblem`

Path: `client/src/components/media/GroupEmblem.jsx`

Purpose: deterministic group identity without storage.

Props:

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `name` | string | required | Group name, used for initials |
| `seed` | string | name | Stable identity seed, normally the group id |
| `src` | string | undefined | Optional future logo URL |
| `label` | string | undefined | Accessible label; empty means decorative |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Preset dimensions |
| `className` | string | `''` | Additional classes |

Behavior:

- Hashes `seed` to one of six geometric pattern variants.
- Uses only token colors: navy, brand, brand-strong, brand-soft, brand-border, surface, warning, warning-strong.
- Renders initials over a translucent center disc for legibility.
- Uses a unique SVG clip path id per instance to avoid document collisions.
- Renders `src` instead when a future logo is provided.
- Same group id always produces the same emblem.
- No image upload or backend change.

### 9.4 `EmptyState` extension

Path: `client/src/components/ui.jsx`

New optional prop: `illustration` (asset name string or React node).

Behavior:

- When present, renders the illustration above the title at a constrained width.
- When absent, keeps the existing grey ring plus Lucide icon.
- The default `icon` remains `Inbox`, preserving all 21 existing call sites.
- Existing `title`, `description`, and `action` behavior is unchanged.
- Illustrations used by empty states are decorative because the title and description carry the meaning.

## 10. Local asset manifest

### 10.1 Created in Phase 1

| Asset | Canvas | Rendered size | Purpose | Accessibility |
| --- | --- | --- | --- | --- |
| `client/src/assets/illustrations/auth-community.svg` | 640x480 (4:3) | Max width 280px, max height `min(210px, 26vh)` | Community savings circle with abstract members, shared ledger, coins, and geometric motifs for the auth welcome panel | Informative; translated alt key `auth.welcomeIllustrationAlt` |

Constraints for this asset:

- Transparent background so it sits on `brand-soft`.
- No text.
- Flat fills and strokes only.
- Token colors only.
- Small file size, no embedded raster data, no external references.

### 10.2 Planned, not created in Phase 1

The following assets are documented for later approved phases and are not part of this implementation:

| Asset | Canvas | Purpose |
| --- | --- | --- |
| `onboarding-groups.svg` | 800x500 | Create or join a group |
| `empty-wallet.svg` | 240x180 | No wallet activity |
| `empty-contributions.svg` | 240x180 | No contributions |
| `empty-loans.svg` | 240x180 | No loan requests or history |
| `empty-reports.svg` | 240x180 | No monthly reports |
| `empty-notifications.svg` | 240x180 | No notifications |
| `empty-members.svg` | 240x180 | Empty member directory |
| `empty-pool.svg` | 240x180 | No pool activity |
| `empty-support.svg` | 240x180 | No problem reports |
| `empty-search.svg` | 240x180 | No search results |
| `report-seal.svg` | 96x96 | Verified report mark |
| `not-found.svg` | 360x280 | 404 page |

Group emblems and member initials are generated components, not stored image files.

## 11. Backend and media decision

### 11.1 Decision

Option A is approved for this phase:

- No uploads.
- No storage service.
- No API contract changes.
- Local SVG illustrations only.
- Generated group emblems and initials-based avatars.

### 11.2 Archived recommendation for a future phase

If real user or group photos are later required, use a separately approved local media module:

- `multer` memory storage plus `sharp` re-encoding.
- WebP output at 256px for avatars and 512px for group logos.
- Opaque UUID filenames outside the web root.
- Maximum 2MB input, magic-byte MIME validation, EXIF stripping.
- New `avatarFileId` and `logoFileId` fields.
- Authenticated `GET /api/v1/media/:id` that authorizes the owner, group members, or platform admins.
- `Cache-Control: private` and `Content-Disposition: inline`.
- Cleanup on replace, leave, or delete.
- No public uploads directory, no S3, no Cloudinary.

This is not implemented in Phase 1.

## 12. Phased plan

| Phase | Scope | Status |
| --- | --- | --- |
| 0 | Audit and this document | Complete |
| 1 | Shared media components, EmptyState extension, auth illustration, build, tests, screenshots | Implemented; awaiting review |
| 2 | Onboarding, group identity, member avatars, profile, 404 | Blocked until Phase 1 review |
| 3 | Purpose-designed empty states | Blocked until Phase 1 review |
| 4 | Restrained report visual identity | Blocked until Phase 1 review |
| 5 | Optional real uploads | Not approved |

## 13. Phase 1 acceptance checklist

- [x] `docs/visual-audit.md` saved.
- [x] `Illustration` component created and documented.
- [x] `Avatar` component created and documented.
- [x] `GroupEmblem` component created and documented.
- [x] `EmptyState` supports illustrations and retains icon fallback.
- [x] Auth welcome illustration integrated; the registration correction keeps it intact.
- [x] Auth welcome panel does not scroll at desktop height.
- [x] Registration card auto-grows instead of clipping its form; verified at 1440x860, 1440x900, 1024x768, and 768x1024.
- [x] Registration requirements render full width in a 2x2 grid; verified at 768x1024, 390x844, and 360x800.
- [x] Actual browser registration succeeds and reaches onboarding.
- [x] English and Kinyarwanda alt text added without changing existing values.
- [x] No API, authentication, ledger, report, or translation behavior changed.
- [x] Production build passes.
- [x] Server and client tests pass.
- [x] Desktop and mobile screenshots captured.
- [x] Results presented for review.

## 14. Phase 1 implementation log

### 14.1 Files

Added:

- `client/src/assets/illustrations/auth-community.svg`
- `client/src/components/media/Illustration.jsx`
- `client/src/components/media/Avatar.jsx`
- `client/src/components/media/GroupEmblem.jsx`
- `client/src/components/media/media.test.jsx`

Changed:

- `client/src/components/ui.jsx` (`EmptyState` accepts an optional `illustration` and keeps the icon fallback)
- `client/src/components/layout/AuthLayout.jsx` (auth welcome illustration)
- `client/src/i18n/locales/en.json` (`auth.welcomeIllustrationAlt`)
- `client/src/i18n/locales/rw.json` (`auth.welcomeIllustrationAlt`)

No server file, API contract, financial calculation, route guard, or existing translation value was changed.

### 14.2 Verification

- `npm.cmd run build`: passed. Vite 8.3.5 transformed 2,846 modules and built in 2.44s.
- `npm.cmd test`: passed. Server: 7 files, 88 tests. Client: 3 files, 24 tests.
- Client tests cover initials/tone determinism, avatar photo and error fallback, deterministic group emblem variants, illustration rendering, and the `EmptyState` icon fallback plus illustration path.
- Headless Chrome at device pixel ratio 1 with reduced motion was used for screenshots and layout measurements. The reviewer still cannot inspect the PNGs directly, so final visual approval is human.

### 14.3 Screenshots

All files are in `docs/screenshots/`. Raw measurements are in `docs/screenshots/auth-metrics.json`.

| File | Viewport | Route |
| --- | --- | --- |
| `auth-login-desktop-1440x900.png` | 1440x900 | `/login` |
| `auth-register-desktop-1440x900.png` | 1440x900 | `/register` |
| `auth-login-desktop-compact-1280x600.png` | 1280x600 | `/login` |
| `auth-register-desktop-compact-1280x600.png` | 1280x600 | `/register` |
| `auth-login-mobile-390x844.png` | 390x844 | `/login` |
| `auth-register-mobile-390x844.png` | 390x844 | `/register` |

### 14.4 Auth layout measurements

`clientHeight` / `scrollHeight`; `fits` means scroll height does not exceed client height.

| Viewport | Route | Page | Card | Form column | Welcome panel | Illustration |
| --- | --- | --- | --- | --- | --- | --- |
| 1440x900 | `/login` | 900/900 | 618/618 | 338/338 | 618/618 | 280x210 |
| 1440x900 | `/register` | 900/900 | 618/618 | 572/572 | 618/618 | 280x210 |
| 1280x600 | `/login` | 600/600 | 566/566 | 338/338 | 566/566 | 280x156 |
| 1280x600 | `/register` | 600/600 | 566/569 | 572/572 | 566/566 | 280x156 |
| 390x844 | `/login` | 844/844 | 366/366 | 338/338 | hidden | hidden |
| 390x844 | `/register` | 844/844 | 700/700 | 672/672 | hidden | hidden |

The illustration is capped by `min(210px, 26vh)`, so at 600px viewport height it renders at 280x156 instead of 280x210. The welcome panel itself fits at both tested desktop heights.

### 14.5 Known limitations

- At viewports shorter than the auth card's natural height (for example 1280x600), the card keeps its full 622px height and the page scrolls instead of clipping the form or adding an internal scrollbar.
- The model cannot read image input. DOM measurements and pixel sampling were used, but final aesthetic review and sign-off must be done by a human reviewer.
- Real photo uploads and storage remain out of scope and unimplemented.

### 14.6 Registration overflow correction

Implemented 2026-11-09 after the registration form was found to overflow its fixed-height desktop card.

Changed:

- `client/src/components/layout/AuthLayout.jsx`: replaced the fixed desktop max-height with an auto-growing `lg:min-h-[620px]` card; the form panel is now in normal flow. The card keeps `overflow-hidden` for the split-panel animation, but expands with the form, so content is not clipped. Registration is top-aligned with `lg:pt-16`; login stays vertically centered.
- `client/src/pages/auth/RegisterPage.jsx`: moved password requirements below the password grid at full width, tightened vertical spacing, and set the submit button to `46px`.
- `client/src/components/auth/PasswordRequirements.jsx`: compact full-width 2x2 requirement grid with smaller icons and text.
- `client/src/components/auth/PasswordRequirements.test.jsx`: added tests for the 2x2 grid and dynamic met-requirement updates.

No API, authentication, validation, hashing, routing, i18n, ledger, or backend behavior was changed.

Measurements from `docs/screenshots/register-metrics.json`:

| Viewport | Page client/scroll | Card client/scroll | Heading | Requirements | Submit | Inputs |
| --- | --- | --- | --- | --- | --- | --- |
| 1440x860 | 860/860 | 620/620 | 400x36 | 400x74, 2 columns | 46px | 46px |
| 1440x900 | 900/900 | 620/620 | 400x36 | 400x74, 2 columns | 46px | 46px |
| 1024x768 | 768/768 | 620/620 | 400x36 | 400x74, 2 columns | 46px | 46px |
| 768x1024 | 1024/1024 | 588/588 | 400x36 | 400x74, 2 columns | 46px | 46px |
| 390x844 | 844/844 | 688/688 | 316x28 | 316x90, 2 columns | 46px | 44px |
| 360x800 | 800/800 | 688/688 | 286x28 | 286x90, 2 columns | 46px | 44px |

The page has no horizontal or vertical overflow at any tested size. The language selector does not overlap the heading at any tested size. At 1440x860 and 1440x900 the form card fits exactly (`scrollHeight` equals `clientHeight`) with the sign-in row visible.

Functional checks:

- Password requirements update from 1 met requirement on a weak password to 4 met on `Test@1234`.
- A real registration through the rendered UI succeeded: the browser reached `/onboarding` with the heading “Set up your saving group”, no alert, and `ibimina_token` stored.
- Pixel sampling of the captured desktop and mobile screenshots found rendered heading, requirements, submit-button, and sign-in content in the expected regions. Final aesthetic sign-off still requires human review.

Verification:

- `npm.cmd run build`: passed.
- `npm.cmd test`: passed. Server: 7 files, 88 tests. Client: 4 files, 26 tests.
- `npm.cmd --prefix client test` after the new requirement test: 4 files, 26 tests.

Screenshots (all in `docs/screenshots/`):

- `register-desktop-1440x860.png`
- `register-desktop-1440x900.png`
- `register-desktop-1024x768.png`
- `register-tablet-768x1024.png`
- `register-mobile-390x844.png`
- `register-mobile-360x800.png`

## 15. Change control

- Phase 1 ends at the review gate. Do not start Phase 2 without explicit approval.
- Do not introduce uploads or storage infrastructure without a separate approved scope.
- Do not modify existing translation values; add keys only.
- Do not change financial calculations, ledger behavior, role guards, API contracts, report validation, or publishing behavior for visual work.
- If an asset needs a new color, extend the token set first rather than hard-coding a new value.
