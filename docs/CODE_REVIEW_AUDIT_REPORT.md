# KLE Connect — Code Review Audit & Architecture Report

> **Date:** 2026-12-27
> **Review Mode:** Whole-Repository Audit + Two-Axis Review (Standards vs. Specification) + Security Boundary Review + Baseline Triage
> **Audit Mode Policy:** Read-only code review (no application source files were modified during this audit)
> **Release Verdict:** **PREVIEW READY / PRODUCTION HOLD** (1 × P0 production startup blocker, 4 × P1 blockers, 5 × P2 issues, 2 × P3 items)

---

## 1. Review Scope & Baseline Environment

Per `CHANGE-SCOPE.md` and `REPOSITORY-AUDIT.md`, facts below were read directly from the workspace and executed commands during this review:

| Field | Observed Value |
| --- | --- |
| Target | Whole-repository audit (no git repository initialized in `/app/applet`) |
| Git History / Merge Base | **Unavailable** (`fatal: not a git repository`) — `git diff`, `git merge-base`, and `git blame` could not run |
| Status Attribution | Marked `Snapshot` (no git blame history to distinguish `Introduced` vs. `Regression` vs. `Pre-existing`) |
| Runtime | Node.js `v22.24.0`, React `19.0.1`, Vite `8.4.5` (installed), TypeScript `7.0.2`, Express `4.21.2`, Tailwind CSS `4.3.3` |
| Data Mode | `DATA_SOURCE_MODE=mock` (in-memory repositories; `databaseConnected: false`) |
| Expected Load | **Assumed prototype / campus preview load** (single college; concurrent in-memory demo sessions — not load-tested) |
| Risk Tier (`APPROVAL.md`) | **High** (covers authentication, RBAC, governance, student account deletion, and deployment config — requires human approval) |
| Excluded / Unread | `node_modules/`, `dist/` bytes, binary media assets, `npm audit`, live browser click-through, screen-reader/NVDA checks |

### Baseline Check Results (`SCANNER-TRIAGE.md`)

| Command | Exit Code | Result | Fingerprint / Notes |
| --- | --- | --- | --- |
| `npm run lint` (`tsc --noEmit`) | `0` | **PASS** | 0 TypeScript errors |
| `npm run build` (`vite build`) | `0` | **PASS (with warnings)** | 1,733 modules transformed in 890ms; `dist/assets/index-V6jaX1-n.js` = `906.19 kB` (gzip `221.43 kB`); Vite native-config warning on `vite.config.ts:22` (`__dirname`) |
| `npm run test:a11y` | `0` | **PASS** | 11 / 11 passed (2 suites) |
| `npm run test:e2e` | `0` | **PASS** | 2 / 2 passed (1 suite: module parity & route contracts) |
| `npm run test:security` | `0` | **PASS** | 8 / 8 passed (1 suite: headers, 401/403 RBAC, CORS, traversal, secret scan, malformed/oversized JSON) |
| `npm run test:unit` | `1` | **FAIL** | 26 / 29 passed (3 failed in legacy suites; `UT-V4-FE` passed 4 / 4) |
| `npm test` (full suite) | `1` | **FAIL** | **81 / 115 passed, 34 failed across 12 legacy suites** (multi-branch / superseded role fixtures) |
| `git status` / `git blame` | `128` | **UNAVAILABLE** | Not a git repository |
| `npm audit` / browser runtime QA | — | **Not run** | Outside read-only static/test baseline executed this turn |

**12 failing legacy test suites:** `IT-PLC10`, `ST-GOV11`, `IT-NOTIF12`, `IT-BOT13`, `ST-AUTH3`, `IT-EVT5`, `IT-WF7`, `IT-REG8`, `IT-SRT9`, `UT-REPO`, `UT-AC14`, `UT-CAL6`.
*(All newly written v4.0 tests `UT-V4-FE` and `PROTOTYPE-AUTH` pass; failure count reflects superseded multi-branch and 5-role expectations still in legacy tests.)*

**Static sink grep check (`src/` and `server/`):** Zero occurrences of `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `eval(`, `new Function`, `window.open`, `window.alert`, `localStorage`, or `sessionStorage` in executable code (only explanatory comments in `AuthContext.tsx:42` and `client.ts:6`).

---

## 2. What Was Earlier (Before Recent Skills & v4.0 Updates)

From existing repository documents (`docs/STAGE1_SETUP.md`, `docs/DEPLOYMENT_AND_HANDOVER.md`) and current legacy tests:

1. **Multi-branch, 5-role model:**
   - Platform originally modelled multiple KLE branches (`sample-college-a`, `sample-college-b`, branch dropdown filters on Events, Calendar, and Placements).
   - **5 documented roles:** `STUDENT`, `TEACHER`, `CLUB_REPRESENTATIVE`, `PLACEMENT_REPRESENTATIVE` (Placement Officer), and `SUPER_ADMIN` (Main Admin), plus `Branch Principal` scoped per branch.
   - `docs/STAGE1_SETUP.md:13-14` originally scoped Release 1 as strictly information-only with no registrations.
2. **Earlier UI & Dashboard state:**
   - Visible `"branch"` / `"College / branch"` / `"Branch Principal"` labels and branch selector dropdowns across Events, Event Calendar, About, Event Details, Placements, Placement Management, Professor forms/lists, Principal approvals, and Notifications.
   - Main Admin dashboard lacked visual Analytics bar charts and lacked an interactive Issue Detail inspection dialog.
   - Announcements page was a placeholder without a dynamic LED ticker.
   - Event Details did not have a separate Approved Event Results & Winners card.
   - Home page contained a public `/admin` reference and multi-branch phrasing.
   - AI Event Assistance did not query live authenticated student registrations.
   - Placements page lacked the bottom verified-company logo carousel strip and concise v4.0 card layout.
   - Legacy docs (`docs/DEPLOYMENT_AND_HANDOVER.md:12`) still reflect an older snapshot where `104 / 104` tests passed under the multi-branch design.
3. **Earlier verification workflow:**
   - Changes were checked primarily via ad-hoc compilation and targeted tests without a formal two-axis review (Standards vs. Specification), structured P0–P3 severity taxonomy, security boundary review, or baseline failure fingerprinting.

---

## 3. What Was Implemented After Skills

### A. After the `ponytail` Coding Skill (v4.0 Frontend Implementation — Prior Turns)

1. **Single-college, 4-role frontend alignment:**
   - Roles aligned visually to `Main Admin`, `Principal`, `Professor`, and `Student` (single college: `KLE College`).
   - Two public sign-in portals only (`Student Sign In`, `Professor Sign In` shared by Principal + Professor). Main Admin uses the private `/admin-access` route; public `/admin` link removed from `HomePage.tsx`.
   - Removed the `"College / branch"` `<SelectField>` dropdown from `src/pages/event-calendar/EventCalendarPage.tsx` (passes `collegeId: 'ALL'`).
   - Removed visible `"branch"` / `"Branch Principal"` / `"Sample Branch A"` UI copy across: `EventsPage.tsx`, `EventCalendarPage.tsx`, `EventDetailsPage.tsx`, `AboutPage.tsx`, `PlacementsPage.tsx`, `PlacementDetailsPage.tsx`, `PlacementOfficerManagePage.tsx`, `NotificationsPage.tsx`, `ProfessorEventsListPage.tsx`, `ProfessorEventFormPage.tsx`, `ProfessorRegistrationsPage.tsx`, `ProfessorApprovalStatusPage.tsx`, `PrincipalApprovalsPage.tsx`, `DesignSystemPage.tsx`, `CinematicHero.tsx`, `IntroPage.tsx`, and `Footer.tsx`.
   - Internal TypeScript field bindings (`studentBranch`, `isBranchPrincipal`) were intentionally preserved so existing backend DTO contracts do not break.
2. **New v4.0 Frontend Components & Modules:**
   - `src/components/announcements/AiAnnouncementTicker.tsx` + `src/modules/announcements/feed.ts`: LED-style ticker (`#120606` bezel, `#2a0303` screen, `#ff2a1f` text, monospace dot-matrix styling, fixed white column headers, hover + button pause, expiry filtering, deduplication, `>= 2` items per category).
   - `src/components/placements/VerifiedCompanyLogoStrip.tsx`: horizontal moving logo carousel enforcing verified-only assets (0 invented logos/partnerships; transparent empty state).
   - `src/modules/governance/v4MonitoringFixtures.ts`: simulated Role Monitoring rows (`Principal`, `Professors`, `Students`), Analytics breakdown (`Most viewed events: "Not available — view tracking not connected"`), and 8 structured issue records including `NOT_CONNECTED` for the deferred database.
3. **Admin Dashboard, AI Event Assistance & Event Results:**
   - `src/pages/admin-dashboard/AdminDashboardPage.tsx`: added 3 CSS horizontal bar charts (`Accounts by Role`, `Registrations by Category — NOT Attendance`, `Invitation Lifecycle`) and a functional `Simulated Issue Details` inspection `Dialog`.
   - `src/pages/assistants/AssistantsPage.tsx`: wired **AI Event Assistance** to live `fetchMyRegistrationsApi()` strictly for authenticated students (`Pending`, `Selected`, `Not Selected`, `Cancelled`), fixing the DTO property mismatch (`eventName` and `status`).
   - `src/pages/event-details/EventDetailsPage.tsx`: added `Approved Event Results & Winners` card sourced from `SAMPLE_APPROVED_EVENT_RESULTS` (strictly separated from student accounts and registration records).
4. **Tests Added:**
   - `tests/unit/v4-frontend-requirements.test.ts` (4/4 passing) covering announcement feed deduplication/expiry, role monitoring rows, LED tokens/no public `/admin`, Admin charts/dialog, live `fetchMyRegistrationsApi` wiring, Event Results card, and removal of the calendar branch dropdown.
   - `tests/integration/prototype-auth-roles.test.ts` (7/7 passing) verifying single-college 4-role auth/RBAC, invitation lifecycle, Principal activation, and unique student registration numbers.

### B. After the `code-review` Skill (This Turn — Read-Only Audit)

Applied each relevant guide referenced by `SKILL.md`:

| Skill File Applied | How It Was Executed Here |
| --- | --- |
| `LAYERS.md` | Evaluated the repo against the 7 review layers (verified work, AI review, security review, required CI, human approval, flags/queue, rollback). Identified Layer 4 CI test-suite failure (34 legacy failures) and missing PR/flag automation. |
| `APPROVAL.md` | Classified the application snapshot as **High risk** (auth, RBAC, governance, student permanent delete, server config) requiring human approval; bot review cannot approve. |
| `REVIEWER.md` | Produced evidence-first findings ranked P0–P3 with minimum trigger, verified `file:line`, consequence, and separated **observed** vs. **source-supported** vs. **disproved** leads. |
| `CHANGE-SCOPE.md` | Checked git state (`not a git repository`), documented unresolvable merge-base/blame, switched cleanly to whole-repository audit mode rather than inventing `HEAD~1..HEAD`. |
| `SCANNER-TRIAGE.md` | Executed baseline commands (`lint`, `build`, `test:a11y`, `test:e2e`, `test:security`, `test:unit`, `npm test`), recorded exact exit codes and failure fingerprints, performed static sink sweep. |
| `SECURITY-AUDITS.md` | Examined trust boundaries, principals, entropy of activation/invite codes, session storage, RBAC checks, XSS/formula injection defenses, headers/CORS, and hardcoded credentials. |
| `TWO-AXIS.md` | Kept **Standards** and **Specification** evaluations completely separate with independent counts and verdicts. |
| `REPOSITORY-AUDIT.md` | Verified architecture, module line counts, docs drift, expected load assumptions, and kept the audit strictly read-only. |
| `TUNING-THE-REVIEWER.md` | Recommended fixing repeated branch-drift and legacy-test noise at the source (update/retire stale fixtures, add CI/lint checks) instead of ignoring failures. |
| `RECEIVING-FEEDBACK.md` | Recorded verified dispositions (`Act on`, `Consider`, `Noted`, `Dismissed`) and disproved candidate bugs (e.g., confirmed `activationCredentialHash` IS cleared on activation). |

---

## 4. How the Application Is Implemented

### 4.1 High-Level Architecture

- **Monorepo single-server setup (`server.ts`):**
  - Express 4 serves both `/api/v1/*` backend routes and the React 19 SPA.
  - In development (`NODE_ENV !== 'production'`), Express mounts Vite middleware (`vite.createServer({ middlewareMode: true })`).
  - In production (`NODE_ENV === 'production'`), Express serves static built files from `dist/` with SPA fallback (`index.html`), returning JSON `404` for unknown `/api/*` paths.
  - Listens on `0.0.0.0:3000`.
- **Middleware Pipeline (`server.ts:65-75,161-165`):**
  1. `trust proxy` = `1`, `x-powered-by` disabled
  2. `correlationIdMiddleware` (`X-Request-Id`, validated regex or UUID fallback)
  3. `securityHeadersMiddleware` (`nosniff`, `Referrer-Policy`, `X-Permitted-Cross-Domain-Policies: none`; omits `X-Frame-Options` for iframe preview compatibility)
  4. `createCorsMiddleware` (explicit origin allowlist; empty = same-origin only; no wildcard `*`)
  5. `express.json({ limit: config.bodyLimit })`
  6. `createRequestLoggerMiddleware` (structured JSON logs with correlation IDs)
  7. `attachPrincipal` (resolves `Authorization: Bearer <token>` against `InMemorySessionStore`)
  8. Feature routers → `notFoundHandler` → `createErrorHandler` (consistent JSON envelope, no stack traces leaked)

### 4.2 Module Boundaries (16 Parity Modules)

Confirmed by passing `npm run test:e2e` (`2/2`):

- **Backend (`server/modules/`):** `identity`, `colleges`, `technical-events`, `cultural-events`, `event-discovery`, `event-workflow`, `event-registration` (+ `exportService.ts`), `placements`, `announcements`, `search`, `notifications`, `chatbot`, `governance`, `submissions-review`, `student-roster`, `audit`, `email`, `file-management`, `ai-extraction`, `campus-events-assistant`, `placement-assistant`.
- **Frontend (`src/modules/`):** 1:1 domain API/context layer mirroring the backend boundaries (`identity/AuthContext.tsx`, `events/{api,workflowApi,registrationApi}.ts`, `placements/api.ts`, `governance/{api,v4MonitoringFixtures}.ts`, `chatbot/api.ts`, `announcements/feed.ts`, `contact/supportApi.ts`).

### 4.3 Authentication, Sessions & RBAC

- **Session mechanism (`server/shared/auth.ts:42-89`, `src/modules/identity/AuthContext.tsx:41-59`):**
  - Cryptographically random 32-byte opaque Bearer token (`crypto.randomBytes(32).toString('base64url')`), 2-hour TTL.
  - Server stores sessions in `InMemorySessionStore` (`Map`); client holds the token **strictly in JS memory** (`useRef`), never in `localStorage` or `sessionStorage`.
  - Passwords hashed with Node `crypto.scryptSync` + 16-byte random salt, verified via `crypto.timingSafeEqual` (`server/repositories/mock/identity-store.ts:28-49`).
- **Role portals (`server/modules/identity/index.ts:529-612`):**
  - `portal: 'student'` → Student only (`isStudentOnly`).
  - `portal: 'professor'` → Active Professor **and** Principal; blocks Students and blocks Main Admin (`403`).
  - `portal: 'admin'` → Private `/admin-access` route; Main Admin (`SUPER_ADMIN`) only; logs `HIGH` severity failed login on non-admin attempts.
- **Account lifecycle & RBAC (`server/modules/governance/index.ts`):**
  - **Main Admin (`SUPER_ADMIN`):** `/api/v1/admin/*` — overview, user management/role updates, Principal activation issuance, analytics, simulated monitoring, error/audit logs, settings. **Explicitly blocked (`403`) from permanently deleting student accounts.**
  - **Principal (`TEACHER` + `isBranchPrincipal: true`):** `/api/v1/principal-dashboard/*` & `/api/v1/principal/*` — event approvals/proposals (self-approval blocked), single-use Professor invitation create/revoke, Professor activate/deactivate, Student view/update/deactivate/**permanent delete** (with `confirmDelete: true` and preservation of historical registrations).
  - **Professor (`TEACHER`):** `/api/v1/professor/*`, `/api/v1/professor-manage/*`, `/api/v1/placements/manage/*` — event drafts/submissions/edit proposals, home-college shortlisting & final list submission, placement drive/outcome management, Student view/update/deactivate (**permanent delete blocked `403`**).
  - **Student (`STUDENT`):** self-signup with unique `registrationNumber`, view events/calendar/placements, individual/team registration & pending cancellation, notifications, read-only AI chatbot & live registration status lookup.

### 4.4 Key Domain Data Flows

1. **Event Approval Workflow (`server/modules/event-workflow/index.ts`):**
   - Draft → Submitted → Principal decision (`APPROVE` / `REJECT` / `NEEDS_CORRECTION`) → Published.
   - Editing an already-published event creates a `pendingEditProposal` instead of mutating live data; students keep seeing the approved version until re-approved.
   - Poster uploads validate MIME type, `<= 500 KB` size, and binary magic bytes (PNG/JPEG/WEBP).
2. **Event Registration & Exports (`server/modules/event-registration/{index,exportService}.ts`):**
   - Student-submitted registration details are immutable (`PUT/PATCH/DELETE` forbidden). Cancellation is allowed only while `PENDING`.
   - Professors shortlist `SELECTED`/`NOT_SELECTED` (team decisions apply as a single unit). Only explicitly submitted final lists are sent to organisers.
   - XLSX (`exceljs`) and PDF (`pdfkit`) exports include **only `SELECTED` entries** and run `neutralizeSpreadsheetFormula` on text cells (prefixing `=`, `+`, `-`, `@`, `\t`, `\r`).
3. **Placements Privacy Guard (`server/modules/placements/router.ts:49-99`):**
   - Rejects forbidden private student keys (`marks`, `marksheets`, `cgpa`, `gpa`, `phone`, `email`, `homeAddress`, `documents`, `resume`, `aadhaar`, `pan`, `rollNumber`).
   - Named outcomes appear only when **both** `collegeAuthorised === true` and `studentConsentGiven === true`.
4. **Student AI Chatbot (`server/modules/chatbot/index.ts`):**
   - Deterministic, read-only mock grounded provider strictly for active `STUDENT` accounts; refuses workflow mutations and private data queries.
   - On the frontend (`src/pages/assistants/AssistantsPage.tsx`), AI Event Assistance combines event recommendations with live `fetchMyRegistrationsApi()` lookup for students, keeping AI Placement Assistance strictly separate.

### 4.5 Frontend Implementation

- **Routing (`src/app/routes.ts`):** 32 declarative route entries with explicit `showBackButton` and `showAppChrome` flags; top nav contains `Home`, `Events`, `Placements`, `About`, `Contact` (no public `/admin` link).
- **UI & Design System (`src/shared/ui/`, `src/index.css`):** Tailwind CSS v4 tokens, reusable accessible `Dialog` (keyboard trap, Escape close, focus restore), `FormControls` (labels, `aria-invalid`, `aria-describedby`), `StateViews` (Loading/Empty/Error/Success), skip link, visible `:focus-visible` outlines, and v4.0 LED ticker styling with reduced-motion support.

---

## 5. Two-Axis Code Review Verdicts (`TWO-AXIS.md`)

*(Kept strictly separate — Standards conformity never masks a missing requirement and vice versa.)*

### Axis A — Repository Standards Review
- **Standards checked:** TypeScript strictness (`tsc --noEmit`), Express security conventions (`server/shared/security.ts`), error envelopes (`server/shared/errors.ts`), accessibility tests (`tests/accessibility/`), structural boundaries (`REPOSITORY-AUDIT.md`), documentation accuracy.
- **Count:** **0 × P0, 1 × P1, 4 × P2, 1 × P3** (6 findings).
- **Most consequential Standards issue:** `npm test` fails with 34 legacy failures across 12 suites, preventing CI from serving as a reliable merge gate (`LAYERS.md` Layer 4).

### Axis B — Specification Review (KLE Connect v4.0 Requirements)
- **Specification source:** User-supplied v4.0 single-college 4-role requirements (as reflected in active session prompt and v4.0 tests).
- **Count:** **1 × P0, 3 × P1, 1 × P2, 1 × P3** (6 findings).
- **Most consequential Specification / Production issue:** `"start": "node server.ts"` fails on Node v22.24.0 due to TypeScript `enum` syntax (`server/shared/types.ts`), blocking standalone production startup, alongside unauthenticated `401` gating on `/api/v1/events` where v4.0 specifies public browsing.

---

## 6. Consolidated Evidence-First Findings (P0 → P3)

| # | Severity | Axis | Status | Verdict | Location | Evidence / Trigger & Consequence | Smallest Concrete Fix |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **P0** | Spec / Ops | Snapshot | Confirmed failure | `package.json:9`, `server/shared/types.ts:7-76` | `"start": "node server.ts"` fails under Node `v22.24.0` because `export enum` requires transformation (`docs/DEPLOYMENT_AND_HANDOVER.md:23-25`). Blocks standalone production boot. | Compile server TS to JS during build (or run `tsx server.ts` / convert enums to `as const` objects). |
| 2 | **P1** | Spec / Security | Snapshot | Confirmed failure (prod blocker) | `server/repositories/mock/identity-store.ts:52-53`, `src/pages/auth/AdminAccessPage.tsx:61`, `StudentLoginPage.tsx:53`, `ProfessorLoginPage.tsx:136-137` | Hardcoded demo credentials (`KleMock!2026`, `KLE-PRIN-ACT-2026`) are compiled into the client `dist/` bundle and displayed in UI banners. Acceptable for mock preview only; critical exposure if deployed live. | Strip demo hints from client auth pages and remove `MOCK_DEMO_CREDENTIAL` fallback before production release. |
| 3 | **P1** | Spec / Security | Snapshot | Confirmed failure (prod blocker) | `server/modules/identity/index.ts:226,300,529`; `server/modules/governance/index.ts:337`; `identity-store.ts:56` | No rate limiting, lockout, or backoff on `/login`, `/principals/activate`, or `/professors/redeem-invitation`. Principal activation code uses 24-bit entropy (`randomBytes(3)`); Professor invite uses 32-bit entropy (`randomBytes(4)`). Reachable brute-force surface in production. | Add rate limiting/lockout middleware and increase code entropy to `>= 8` bytes (`randomBytes(8)`) plus attempt expiry. |
| 4 | **P1** | Spec | Snapshot | Confirmed failure | `server/modules/event-discovery/index.ts:122-123` | `GET /api/v1/events` enforces `requireAuth` + `requireActiveKleMember`, returning `401` to signed-out visitors. Contradicts v4.0 requirement that public visitors can browse public pages/events without signing in. | Confirm intended policy with owner; if public browsing is required, remove `requireAuth` from read-only published listing endpoints (keeping registration/chatbot gated). |
| 5 | **P1** | Standards | Snapshot | Confirmed failure | `npm test` (12 suites: `IT-PLC10`, `ST-GOV11`, `IT-NOTIF12`, `IT-BOT13`, `ST-AUTH3`, `IT-EVT5`, `IT-WF7`, `IT-REG8`, `IT-SRT9`, `UT-REPO`, `UT-AC14`, `UT-CAL6`) | **34 / 115 tests fail** because legacy tests assert removed multi-branch fixtures (`sample-college-b`, `BRANCH_PRINCIPAL`, `Placement Officer`, Stage 6 branch dropdown). Breaks automated CI regression gate (`LAYERS.md`). | Update or archive superseded multi-branch test fixtures to match the approved single-college 4-role contract. |
| 6 | **P2** | Standards | Snapshot | Confirmed failure | `server/modules/placements/router.ts:103-105,119-157`; `event-discovery/index.ts:96-99`; `chatbot/index.ts:132-134` | `getPlacementOfficerCollegeScope` falls back to hardcoded `'sample-college-a'` and uses `"Placement Officer"` naming; `requireActiveKleMember` / `requireActiveStudent` return `403` instead of `401` if `!req.principal` (masked only when `requireAuth` precedes them). | Return `UnauthorizedError` (401) when `!req.principal`, remove hardcoded college fallback, and align error wording to Professor/Main Admin. |
| 7 | **P2** | Standards / Security | Snapshot | Needs evidence (prod config) | `server/shared/security.ts:31-38` | Baseline headers are strong (`nosniff`, `Referrer-Policy`, `X-Permitted-Cross-Domain-Policies: none`), and `X-Frame-Options` is intentionally omitted for preview iframes; however, `Content-Security-Policy` (`frame-ancestors`) and `Strict-Transport-Security` (for HTTPS prod) are absent. | Add CSP (with approved `frame-ancestors` for preview) and conditional HSTS in production mode behind TLS. |
| 8 | **P2** | Spec | Snapshot | Confirmed failure | `src/modules/governance/v4MonitoringFixtures.ts:176-181`, `server/shared/auth.ts:42-89`, `server/modules/identity/index.ts:405-423` | `buildRoleMonitoringRows` hardcodes `prof-plc` status as `'Issue Detected'` instead of reading `issues`. All sessions and mock data live in memory and reset on restart. Invitation redemption happens after account creation (rollback in mock mode; requires DB transaction in prod). | Derive `prof-plc` status from filtered `issues`; enforce atomic DB transaction when migrating Stage 15 persistence. |
| 9 | **P2** | Standards | Snapshot | Observation (structural smell) | `event-registration/index.ts` (1,225L), `AdminDashboardPage.tsx` (1,149L), `event-workflow/index.ts` (1,119L), `placements/router.ts` (1,093L); `dist/assets/index-V6jaX1-n.js` (`906.19 kB`) | Four files cross the ~1,000-line multi-responsibility inspection threshold (`REPOSITORY-AUDIT.md`), and the frontend ships as one 906 kB bundle without route code-splitting. | Incrementally split routes/tabs by responsibility and introduce `React.lazy()` route splitting when touching those areas. |
| 10 | **P2** | Standards | Snapshot | Confirmed failure | `docs/DEPLOYMENT_AND_HANDOVER.md:12,88-102`, `docs/STAGE1_SETUP.md:13-14`, `server.ts:84`, `vite.config.ts:22,23,39` | Docs still state `104 / 104 passed`, `Branch Principal`, and `Placement Officer`; `/api/v1/health` still outputs `stage: "stage-3-auth-mock"`; `vite.config.ts` emits a `__dirname` native-config warning on Vite 8. | Sync docs and health metadata to v4.0; replace `__dirname` with `import.meta.dirname` in `vite.config.ts`. |
| 11 | **P3** | Spec | Snapshot | Observation | `server/modules/event-discovery/index.ts:140-141`, `server/shared/auth.ts:181,212,218`, `src/components/cinematic/{EventSearchBar,FeaturedEventCard}.tsx:30-31` | Leftover `"branch"` / `"Branch Principal"` wording remains in a few backend error strings and source comments after frontend copy cleanup. | Clean up error strings/comments when touching those files. |
| 12 | **P3** | Security | Snapshot | Needs evidence | `package.json:26`, `docs/DEPLOYMENT_AND_HANDOVER.md:38` | `docs/DEPLOYMENT_AND_HANDOVER.md` flags transitive `exceljs` advisories (`unzipper`, `uuid`), not re-verified via `npm audit` in this read-only run. | Run `npm audit` and review upgrade path before production go-live. |

---

## 7. Disproved Leads & Verified Strong Controls (`RECEIVING-FEEDBACK.md` / `REVIEWER.md`)

- **Disproved — Principal activation code reuse:** Checked `server/repositories/mock/identity-store.ts:427-441` (`updateAccountPassword`). Confirmed it sets `activationCredentialHash: null`, `mustSetPassword: false`, and `accountStatus: AccountStatus.ACTIVE`, preventing replay after activation.
- **Verified Strong — Client token & XSS safety:** Zero `localStorage`/`sessionStorage` token storage; zero `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or `new Function` in `src/` and `server/`.
- **Verified Strong — Password hashing:** Per-user random salt + `scryptSync` + `timingSafeEqual` (`identity-store.ts:28-49`).
- **Verified Strong — XLSX formula injection protection:** `neutralizeSpreadsheetFormula` in `server/modules/event-registration/exportService.ts:22-27` safely prefixes `=`, `+`, `-`, `@`, `\t`, `\r`.
- **Verified Strong — Placement private-field blocking:** Explicit server-side rejection of marks, marksheets, CGPA, phone, email, home address, documents, and resumes (`server/modules/placements/router.ts:49-99`).
- **Verified Strong — Error handling & CORS:** No wildcard CORS for untrusted origins; malformed JSON returns `400`, oversized bodies return `413`, unexpected errors return `500` with correlation ID and zero stack traces (`test:security` 8/8 passed).

---

## 8. Unchecked Areas & Missing External Dependencies

- **Git diff / blame / PR history:** No `.git` directory present in workspace.
- **Persistent database & migrations:** Deferred (`DATA_SOURCE_MODE=mock`); all records reset on server restart.
- **Missing backend endpoints/fields:** Event Results / Winners API, Verified Hiring Company Logo API, Event View Tracking API (`Most viewed events` explicitly displays `"Not available — view tracking not connected"`), placement DTO fields (`requiredSkills`, `recruitmentDate`, `applicationDeadline`, `applicationUrl`), and server-side Issue Monitoring persistence.
- **Manual / runtime QA not run:** Live browser click-through of updated views, mobile/tablet physical viewport checks, NVDA/VoiceOver screen-reader verification, `npm audit`, and load testing under real DB concurrency.

---

## 9. Recommended Remediation Order

1. **Before any production deploy (P0/P1):**
   - Fix Node startup compatibility (`package.json` `"start"` / server build or `as const` enums).
   - Remove hardcoded demo passwords/codes from client auth pages and server seed fallback.
   - Add rate limiting/lockout and increase activation/invite code entropy.
   - Decide & align `/api/v1/events` public vs. authenticated access policy.
2. **Restore green CI gate (P1):**
   - Update or retire the 12 failing legacy multi-branch test suites so `npm test` passes cleanly as a merge blocker (`LAYERS.md`).
3. **Hardening & maintainability (P2/P3):**
   - Derive `prof-plc` monitoring row dynamically from `issues`.
   - Fix `401` vs. `403` guard consistency in `requireActiveKleMember` / `requireActiveStudent`.
   - Add production CSP (`frame-ancestors`) & HSTS headers, sync docs & `/api/v1/health` metadata, update `vite.config.ts` `__dirname` to `import.meta.dirname`.
   - Split 1,000+-line modules and add route-level code splitting incrementally.
