# KLE Connect — Security Audit Report & Implementation Review

> **Date:** 2026-12-27
> **Audit Mode:** Single-session, read-only, source-first **guidance audit** (per uploaded `SKILL.md` / `DELEGATION.md`)
> **Workspace Policy:** Strictly read-only — **no application source files were modified** during this audit
> **Target:** Full KLE Connect web application (`React 19` + `TypeScript` + `Express 4` + `Vite 8` + `Tailwind CSS 4`, `Node v22.24.0`, `DATA_SOURCE_MODE=mock`)
> **Overall Security Posture:** **Suitable for local/mock prototype preview only — PRODUCTION HOLD** (3 × `high` prod-blocking confirmed findings, 4 × `medium`, 2 × `low`, 6 × `needs_validation` items without severity, 7 × `rejected`/disproved leads)

---

## 1. Execution Mode & Honesty Disclosure

Per `SKILL.md` and `DELEGATION.md`, this session does not provide parallel isolated subagents, an OS-enforced sandbox, or network-approved advisory feeds. Specifically:

- **Single-session review:** All reconnaissance, hunting, and falsification passes were performed sequentially in one session; no independent verifier subagent re-checked findings.
- **No OS sandbox / no live HTTP probing:** All claims are source-grounded and backed by the offline/local test suite only. No live endpoints were probed and no outbound network requests were made.
- **No git repository:** `git status`, `git log`, `git diff`, and `git rev-parse` return `fatal: not a git repository`. No merge base, PR history, or blame attribution exists.
- **No `THREAT-MODEL.md` in repo:** Trust boundaries and attacker assumptions below are derived directly from the repository source and user-supplied v4.0 requirements (drafting a formal `THREAT-MODEL.md` is recommended as a follow-up).
- **No `npm audit` / online advisory lookup:** Dependency advisories were not fetched from the network. The workspace uses `bun.lock` (`110,106` bytes) without a `package-lock.json`.
- **Severity rule:** Severity (`critical` / `high` / `medium` / `low` / `informational`) is assigned **only** to `confirmed` findings. `needs_validation` leads carry **no severity**.

### Baseline Verification Commands Observed

| Command | Exit Code | Result | Key Notes |
| --- | --- | --- | --- |
| `npm run lint` (`tsc --noEmit`) | `0` | **PASS** | 0 TypeScript errors |
| `npm run build` (`vite build`) | `0` | **PASS (warnings)** | `dist/assets/index-V6jaX1-n.js` (`906.19 kB` / gzip `221.43 kB`); `__dirname` warning on `vite.config.ts:22` |
| `npm run test:a11y` | `0` | **PASS** | 11 / 11 passed (2 suites) |
| `npm run test:e2e` | `0` | **PASS** | 2 / 2 passed (1 suite: module parity & route contracts) |
| `npm run test:security` | `0` | **PASS** | 8 / 8 passed (1 suite: headers, 401/403 RBAC, CORS, traversal, secret scan, malformed/oversized JSON) |
| `npm run test:unit` | `1` | **FAIL** | 26 / 29 passed (3 failed in legacy suites; `UT-V4-FE` 4 / 4 passed) |
| `npm test` | `1` | **FAIL** | **81 / 115 passed, 34 failed across 12 legacy multi-branch suites** (`IT-PLC10`, `ST-GOV11`, `IT-NOTIF12`, `IT-BOT13`, `ST-AUTH3`, `IT-EVT5`, `IT-WF7`, `IT-REG8`, `IT-SRT9`, `UT-REPO`, `UT-AC14`, `UT-CAL6`) |
| `git status` / `git rev-parse` | `128` | **UNAVAILABLE** | Not a git repository |
| Static sink grep (`src/`, `server/`) | `0` | **CLEAN** | 0 executable hits for `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `eval(`, `new Function`, `window.open`, `window.alert`, `document.write`, `localStorage`, `sessionStorage` |

---

## 2. Companion Selection & Exclusions (`SKILL.md` Routing)

| Companion Guide | Status | Reason Grounded in Repository |
| --- | --- | --- |
| `ATTACK-CLASSES.md` | **Selected** | Broad baseline coverage (auth, authz, injection, logging, resource exhaustion, secrets) |
| `WEB-PROTOCOL-AND-AUTH.md` | **Selected** | Express HTTP routes, Bearer sessions, login/activation/invite flows, CORS, trust proxy, headers |
| `CLIENT-SIDE.md` | **Selected** | React 19 SPA, in-memory token handling, XSS sink sweep, preview iframe constraints |
| `DATA-ISOLATION-AND-LIFECYCLE.md` | **Selected** | Student registration privacy, home-college vs. organising-college isolation, `APPROVED_NAMED` placement consent, student deletion rules |
| `AI-AND-LLM.md` | **Selected** | `@google/genai` is in `package.json:21` and `GEMINI_API_KEY` is in `server/shared/config.ts:92`; verified actual usage in `server/modules/chatbot/index.ts` |
| `RESOURCE-EXHAUSTION-AND-AVAILABILITY.md` | **Selected** | Pre-auth synchronous `scryptSync`, unbounded in-memory `Map`/array stores (`posterStore`, `errorLogsStore`), unused `requestTimeoutMs` |
| `SUPPLY-CHAIN-AND-RELEASE.md` | **Selected** | `package.json` startup script defect, `bun.lock` vs. npm scripts, `exceljs`/`pdfkit` dependencies, `.gitignore` hygiene |
| `FRAMEWORK-DEFAULTS (1).md` | **Selected** | Express 4 + Vite 8 defaults (`x-powered-by`, `trust proxy`, body limit, SPA fallback) |
| `CLOUD-AND-DEPLOYMENT.md` | **Excluded** | No Dockerfile, Terraform, Helm, nginx, Caddy, or Kubernetes manifests in repo (proxy/TLS headers tracked under `needs_validation`) |
| `MEMORY-SAFETY-AND-BINARY.md` | **Excluded** | Pure TypeScript/JavaScript Node + React application; no native C/C++/Rust/Wasm code authored in repo |
| `DESKTOP-MOBILE-AND-LOCAL-IPC.md` | **Excluded** | No Electron, Tauri, Android/iOS, or local IPC surfaces |
| `PROTOCOLS-RPC-AND-MESSAGING.md` | **Excluded** | No gRPC, GraphQL, WebSocket servers, MQTT, or message queues in app source |

---

## 3. What Was Earlier (Pre-Skill Baseline)

Based on existing repository documentation (`docs/STAGE1_SETUP.md`, `docs/DEPLOYMENT_AND_HANDOVER.md`), legacy test fixtures, and earlier conversation state:

1. **Multi-branch, 5-role architecture:**
   - The app originally modelled multiple KLE branches (`sample-college-a`, `sample-college-b`) with branch selector dropdowns across Events, Event Calendar, and Placements.
   - Five role concepts existed: `STUDENT`, `TEACHER`, `CLUB_REPRESENTATIVE`, `PLACEMENT_REPRESENTATIVE` (Placement Officer), and `SUPER_ADMIN` (Main Admin), plus `Branch Principal` scoped per branch.
   - `docs/STAGE1_SETUP.md:13-14` originally scoped Release 1 as information-only with no event registrations.
2. **Earlier UI & operational state:**
   - Visible `"branch"`, `"College / branch"`, and `"Branch Principal"` labels appeared across public, faculty, principal, and notification pages.
   - The Home page included a public `/admin` reference and multi-branch phrasing.
   - Admin Dashboard lacked visual analytics bar charts and an interactive issue-inspection dialog.
   - Announcements lacked a dynamic LED ticker; Placements lacked a verified-only logo carousel; Event Details lacked a separate Approved Event Results & Winners card; AI Event Assistance did not read live authenticated student registrations.
   - `docs/DEPLOYMENT_AND_HANDOVER.md:12` reflects an older snapshot where `104 / 104` tests passed under the multi-branch design.
3. **Earlier review & security process:**
   - Verification relied on ad-hoc builds and targeted checks without a formal two-axis code review (Standards vs. Specification), structured security verdict separation (`confirmed` vs. `needs_validation` vs. `rejected`), explicit companion routing, or sink/entropy/DoS hunting.

---

## 4. What Was Implemented After Skills

### A. After the `ponytail` Coding Skill (v4.0 Frontend Implementation — Prior Turns)

1. **Single-college, 4-role frontend alignment:**
   - Aligned visible UI roles to `Main Admin`, `Principal`, `Professor`, and `Student` for a single college (`KLE College`).
   - Kept exactly two public sign-in options (`Student Sign In`, `Professor Sign In` shared by Principal + Professor) and moved Main Admin to the private `/admin-access` route (removed public `/admin` link from `HomePage.tsx`).
   - Removed the `"College / branch"` `<SelectField>` dropdown from `src/pages/event-calendar/EventCalendarPage.tsx` (passes `collegeId: 'ALL'`).
   - Cleaned visible `"branch"` / `"Branch Principal"` / `"Sample Branch A"` copy across public, event, placement, professor, principal, notification, and footer views while preserving internal DTO keys (`studentBranch`, `isBranchPrincipal`) to avoid breaking backend contracts.
2. **New v4.0 UI components & fixtures:**
   - `src/components/announcements/AiAnnouncementTicker.tsx` + `src/modules/announcements/feed.ts`: LED-style ticker (`#120606` bezel, `#2a0303` screen, `#ff2a1f` text, fixed white headers, hover + button pause, expiry filtering, deduplication).
   - `src/components/placements/VerifiedCompanyLogoStrip.tsx`: verified-only horizontal company logo strip (zero invented logos or fake partnerships).
   - `src/modules/governance/v4MonitoringFixtures.ts`: simulated Role Monitoring rows, Analytics breakdown (`Most viewed events: "Not available — view tracking not connected"`), and 8 structured issue records including `NOT_CONNECTED` for the deferred database.
3. **Admin Dashboard, AI Event Assistance & Event Results:**
   - `src/pages/admin-dashboard/AdminDashboardPage.tsx`: added 3 horizontal CSS bar charts (`Accounts by Role`, `Registrations by Category — NOT Attendance`, `Invitation Lifecycle`) and a `Simulated Issue Details` `Dialog`.
   - `src/pages/assistants/AssistantsPage.tsx`: wired **AI Event Assistance** to live `fetchMyRegistrationsApi()` strictly for signed-in students (`eventName`, `status`).
   - `src/pages/event-details/EventDetailsPage.tsx`: added `Approved Event Results & Winners` card separated from registration and account records.
4. **Tests added & verified:**
   - `tests/unit/v4-frontend-requirements.test.ts` (4 / 4 passing).
   - `tests/integration/prototype-auth-roles.test.ts` (7 / 7 passing).

### B. After the `code-review` Skill (Prior Read-Only Audit)

- Produced `/docs/CODE_REVIEW_AUDIT_REPORT.md` documenting two-axis verdicts (Standards vs. Specification), baseline command results, 12 P0–P3 findings, structural smell thresholds, and verified strong controls.

### C. After the `security-audit` Skill (This Turn — Read-Only Security Audit)

- Applied `SKILL.md` plus the 8 selected companions listed in Section 2.
- Performed targeted source inspection across authentication/onboarding, governance, event workflow & poster upload, event registration & XLSX/PDF exports, placement privacy, deterministic AI chatbot, logger/config/security middleware, and client storage/XSS sinks.
- Added new security-specific findings beyond the earlier code review:
  - Unbounded in-memory `posterStore` and `errorLogsStore` / `auditTrail` / `notificationsStore` growth (`SEC-04`).
  - Plaintext Professor invitation codes logged inside `errorLogs` and `auditLogs`, including active `PENDING` codes on email mismatch (`SEC-05`).
  - Non-atomic invitation redemption ordering requiring DB transaction on migration (`SEC-06`).
  - Unused `config.requestTimeoutMs = 15_000` in `server.ts` (`SEC-08`).
  - `SENSITIVE_KEY_PATTERN` gap & `scryptSync` timing skip on missing Principal account (`SEC-09`).
  - Strict separation of `needs_validation` deployment leads (zero fabricated severities) and 7 disproved/rejected leads with exact defeating controls.

---

## 5. How the Application Is Implemented

### 5.1 Runtime Architecture & Middleware Pipeline (`server.ts`)

- Single-server monorepo serving `/api/v1/*` and the React 19 SPA on `0.0.0.0:3000`.
- Development uses `tsx server.ts` mounting Vite middleware; production serves static files from `dist/` with SPA fallback and JSON `404` for unknown `/api/*` paths.
- Middleware execution order (`server.ts:65-75`):
  1. `app.set('trust proxy', 1)` and `app.disable('x-powered-by')`
  2. `correlationIdMiddleware` (`X-Request-Id` validated against `/^[a-zA-Z0-9_-]{8,64}$/` or UUID fallback)
  3. `securityHeadersMiddleware` (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Permitted-Cross-Domain-Policies: none`; intentionally omits `X-Frame-Options` for preview iframe embedding)
  4. `createCorsMiddleware` (explicit allowlist from `CORS_ALLOWED_ORIGINS`; empty = same-origin only; no wildcard `*`)
  5. `express.json({ limit: '1mb' })` (`server/shared/config.ts:89`)
  6. `createRequestLoggerMiddleware` (structured JSON logs for `/api/*`)
  7. `attachPrincipal` (`Authorization: Bearer <token>` lookup in `InMemorySessionStore`)
  8. Feature routers → `notFoundHandler` → `createErrorHandler` (consistent JSON envelope; no stack traces returned)

### 5.2 Trust Boundaries & Principals

| Principal | Auth Mechanism | Server Enforcement Surface | Data Access Scope |
| --- | --- | --- | --- |
| **Anonymous Visitor** | None | `/api/v1/health`, `/api/v1/meta/modules`, `/api/v1/events/posters/:posterId`, `/api/v1/identity/{login,student-signup,principals/activate,professors/redeem-invitation}` | Public health/metadata, poster UUID reads; `/api/v1/events` currently returns `401` |
| **Student (`STUDENT`)** | 32-byte opaque Bearer token (2h TTL, React `useRef`) | `requireAuth`, `requireActiveStudent`, owner check (`studentUserId === principal.userId`) | Published events/placements, own registrations (`PENDING` cancel only), own notifications, read-only deterministic chatbot |
| **Professor (`TEACHER`)** | Shared Professor Sign In Bearer token | `requireApprovedProfessor`, `requireBranchProfessor`, college scope checks | Draft/submit events, edit proposals (never mutate published live events), home-college shortlisting & final list submission, organising-college `SELECTED`-only exports, placement management, student view/update/deactivate (permanent delete blocked `403`) |
| **Principal (`TEACHER` + `isBranchPrincipal: true`)** | Shared Professor Sign In Bearer token (first login via one-time activation code) | `requireBranchPrincipalOnly` | Event approvals/rejections (self-approval blocked), Professor invite create/revoke & activate/deactivate, student permanent delete (`confirmDelete: true`, preserves historical registrations) |
| **Main Admin (`SUPER_ADMIN`)** | Private `/admin-access` Bearer token | Admin router guard (`isMainAdmin`) | Platform overview, role updates (revokes active sessions), Principal activation issuance, analytics, simulated monitoring, error/audit logs, settings (student permanent delete blocked `403`) |

### 5.3 Key Security-Sensitive Flows

- **Password & Token Lifecycle:** Passwords hashed with Node `crypto.scryptSync` + 16-byte random salt, verified with `crypto.timingSafeEqual` (`server/repositories/mock/identity-store.ts:28-49`). Sessions use `crypto.randomBytes(32).toString('base64url')` (`server/shared/auth.ts:42-89`), stored in memory on the server and in React `useRef` on the client (`src/modules/identity/AuthContext.tsx:42`). Role changes and deactivations revoke active sessions via `sessionStore.revokeByUserId(userId)` (`server/modules/governance/index.ts:300,343,736,797,884`).
- **Poster Upload & Serving (`server/modules/event-workflow/index.ts:53-58,90-100,369-456`):** Validates MIME allowlist (`image/png`, `image/jpeg`, `image/webp`), decoded size (`1..500 KB`), and binary magic bytes; serves bytes with `Content-Type: stored.mimeType`, `X-Content-Type-Options: nosniff`, `Content-Disposition: inline`, and `Cache-Control: private, max-age=3600`.
- **Registration & Export Pipeline (`server/modules/event-registration/{index,exportService}.ts`):** Immutable student-submitted fields (`PUT/PATCH/DELETE` explicitly return `403`), `PENDING`-only owner cancellation, unified team shortlisting decisions, locked decisions after final list submission, `SELECTED`-only organising exports via `exceljs` / `pdfkit` with `neutralizeSpreadsheetFormula` (`=`, `+`, `-`, `@`, `\t`, `\r`) and `safeDownloadFilename`.
- **Placements Privacy (`server/modules/placements/router.ts:49-99,159-197`):** Rejects private keys (`marks`, `marksheets`, `cgpa`, `gpa`, `phone`, `email`, `homeAddress`, `documents`, `resume`, `aadhaar`, `pan`, `rollNumber`). Named outcomes appear only when `disclosureStatus === APPROVED_NAMED`, `collegeAuthorised === true`, and `studentConsentGiven === true`.
- **AI Chatbot Boundary (`server/modules/chatbot/index.ts`):** `@google/genai` is listed in `package.json:21` but **never imported anywhere in `src/` or `server/`**. The chatbot uses a deterministic read-only mock grounded provider restricted to active student-only principals, refusing workflow mutations and private data requests.

---

## 6. Security Audit Findings

### 6.1 Confirmed Findings (Source-Grounded, Severity Calibrated)

| ID | Severity | Principal & Entry Surface | Crossed Boundary / CWE | Location | Strongest Control Examined & Defect | Concrete Consequence | Smallest Effective Fix & Regression Case |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **SEC-01** | **high** *(prod blocker)* | Anonymous visitor loading client SPA or reading API auth code | Authentication bypass / hardcoded credential exposure (`CWE-798`) | `server/repositories/mock/identity-store.ts:52-53`; `src/pages/auth/AdminAccessPage.tsx:61`; `StudentLoginPage.tsx:53`; `ProfessorLoginPage.tsx:136-137,175` | Only mock-mode labelling guards these values; no build-time production exclusion prevents them shipping inside `dist/`. | If deployed live with default env vars, any visitor gains immediate `Main Admin`, `Principal`, `Professor`, and `Student` access using hardcoded demo values (`KleMock!2026`, `KLE-PRIN-ACT-2026`). | Remove credential hints from client bundles outside dev/mock flag and refuse startup in `NODE_ENV=production` when `DATA_SOURCE_MODE=mock` or default seed password is active. *Regression:* build check verifying `dist/` contains zero demo passwords. |
| **SEC-02** | **high** *(prod blocker)* | Unauthenticated attacker sending repeated `POST` requests to login, activation, or invite endpoints | Brute-force & pre-auth CPU exhaustion (`CWE-307`, `CWE-400`) | `server/modules/identity/index.ts:226,300,529` | Password verification uses `scryptSync` + `timingSafeEqual` (good against hash cracking), **but zero rate limiting, account lockout, IP throttling, or async offload exists**. | Unlimited password/code guessing against all portals; concurrent requests stall Node's single-threaded event loop via synchronous `scryptSync`, degrading availability for all users. | Add per-IP + per-account rate limiting/backoff middleware and switch password hashing/verification to async `crypto.scrypt`. *Regression:* automated test asserting `429 Too Many Requests` after threshold attempts. |
| **SEC-03** | **high** *(prod blocker)* | Unauthenticated attacker targeting Principal activation or Professor invitation redemption | Insufficient credential entropy (`CWE-331`, `CWE-330`) | `server/modules/governance/index.ts:337`; `server/repositories/mock/identity-store.ts:56` | One-time consumption (`activationCredentialHash = null` / invitation status `REDEEMED`) stops reuse after success, **but does not constrain guessing before consumption**. | Principal activation code uses `crypto.randomBytes(3)` (24 bits / ~16.7M space); Professor invite uses `crypto.randomBytes(4)` (32 bits). Combined with SEC-02 (no rate limit/attempt cap), codes are feasible to enumerate online. | Increase entropy to `>= 8–16` bytes (`randomBytes(16).toString('base64url')`), add short TTL + max failed attempts before invalidation. *Regression:* unit test verifying generated code entropy length and invalidation after N failures. |
| **SEC-04** | **medium** | Authenticated Professor/Principal (`POST /api/v1/professor/event-posters`) or unauthenticated client triggering failed auth/invite logs | Unbounded in-memory resource growth (`CWE-400`, `CWE-770`) | `server/modules/event-workflow/index.ts:369,438`; `server/repositories/mock/index.ts:31,82,235,543` | Upload checks `MAX_POSTER_BYTES` (500 KB) per request and `express.json` caps bodies at `1mb`, **but `posterStore` (`Map`), `errorLogsStore`, `auditTrail`, and `notificationsStore` have zero total entry/byte caps or eviction**. | Repeated valid poster uploads exhaust heap memory (OOM crash); repeated failed activation/invite attempts grow `errorLogsStore` unboundedly. | Enforce max entries + max total bytes (or LRU eviction / orphan cleanup) in `posterStore` and ring-buffer caps on in-memory log/notification arrays until DB migration. *Regression:* test asserting oldest/excess entries are rejected or capped cleanly. |
| **SEC-05** | **medium** | Any reader/export of `errorLogs` or `auditLogs` (currently `SUPER_ADMIN` only) | Sensitive credential written to logs (`CWE-532`) | `server/modules/identity/index.ts:342,355,367,379,392,431` | Server structured logger has `SENSITIVE_KEY_PATTERN` (`server/shared/logger.ts:15-16`), **but `errorLogs.append` / `auditLogs.append` accept free-form strings containing raw `code` / `invitation.code`**. | Line `392` writes an **active `PENDING` invitation code verbatim** into `errorLogs` whenever an email mismatch occurs; lines `342,355,367,379,431` persist submitted/redeemed codes in plaintext. Leaks single-use credentials to log viewers or future SIEM exports. | Log only masked suffix/prefix (e.g., last 2 chars) or a keyed hash / `invitationId`, never raw submitted or live invitation codes. *Regression:* test asserting `errorLogs` / `auditLogs` never contain the raw invitation code string. |
| **SEC-06** | **medium** | Concurrent unauthenticated callers submitting the same valid Professor invitation code | TOCTOU / non-atomic single-use consumption (`CWE-362`, `CWE-367`) | `server/modules/identity/index.ts:405-423` | Post-hoc rollback calls `deleteAccountById` if `redeemInvitation` returns `null`, **which prevents permanent dual accounts in sequential mock calls but is non-atomic under real async DB concurrency**. | Once migrated to a real database without a transaction + conditional `UPDATE ... WHERE status = 'PENDING'` / unique constraint, two simultaneous requests can race between account creation and redemption check. | Wrap account creation and invitation redemption in a single atomic DB transaction with unique email + conditional status update (`WHERE status = 'PENDING'`). *Regression:* parallel `Promise.all` test asserting exactly one `201` and one `409`. |
| **SEC-07** | **medium** *(release blocker)* | Deployment operator running `npm start` | Broken production entrypoint (`Node v22.24.0` TypeScript enum incompatibility) | `package.json:9`; `server/shared/types.ts:7-76` | `"dev": "tsx server.ts"` works locally, **but `"start": "node server.ts"` fails directly on `export enum` syntax under Node `v22.24.0`**. | Blocks standalone production server startup; risks accidental deployment using dev tooling (`tsx`). | Compile server TypeScript to `dist-server/` JS during build and point `"start"` to the compiled artifact (or convert enums to `as const` objects compatible with Node type stripping). *Regression:* CI smoke test running `npm start` health check. |
| **SEC-08** | **low** | Slow or stalled HTTP clients | Missing server-side timeout enforcement (`CWE-400`) | `server/shared/config.ts:19,90`; `server.ts` | `config.requestTimeoutMs = 15_000` is declared and loaded, **but never assigned to Node's HTTP server (`server.requestTimeout`, `server.headersTimeout`) or request middleware**. | Server falls back to Node defaults instead of the documented 15 s timeout policy, weakening Slowloris/stalled-request resistance. | Wire `httpServer.requestTimeout = config.requestTimeoutMs` (and `headersTimeout` / `keepAliveTimeout`) where `app.listen` is created in `server.ts`. *Regression:* verify timeout property is set in server startup test. |
| **SEC-09** | **low** | Unauthenticated caller / log sanitizer / Principal activation timing | Minor auth-guard status bug, spec drift, log redaction gap, timing discrepancy | `server/modules/event-discovery/index.ts:96-99,122-123`; `event-registration/index.ts:107-110,129-132`; `placements/router.ts:103-105,143-146`; `chatbot/index.ts:132-134`; `server/shared/logger.ts:15-16`; `server/modules/identity/index.ts:249-260` | Preceding `requireAuth` currently masks the `403` guards with `401`. | (1) Removing `requireAuth` accidentally would leak `403` instead of `401` on unauth calls; (2) `GET /api/v1/events` returns `401` to signed-out visitors contrary to v4.0 public browsing requirement; (3) `SENSITIVE_KEY_PATTERN` omits `email`, `activationCode`, and `invitationCode`; (4) Principal activation skips `scryptSync` when account is absent, creating a minor timing signal. | Return `UnauthorizedError` (401) when `!req.principal`; resolve public browsing policy for `/api/v1/events`; add `activation[-_]?code|invitation[-_]?code` to `SENSITIVE_KEY_PATTERN`; run dummy `scrypt` comparison when account lookup misses. |

---

### 6.2 Needs Validation Leads (**No Severity Assigned**)

Per `SKILL.md`, these items lack deployment/external evidence and therefore carry **no severity rating**:

| ID | Lead & File Location | Blocker / Missing Evidence | Safe Local / Owner-Observed Verification Check |
| --- | --- | --- | --- |
| **NV-01** | Missing `Content-Security-Policy` (`frame-ancestors`) & `Strict-Transport-Security` (`server/shared/security.ts:31-38`) | Reverse-proxy / CDN headers and exact allowed iframe embedding origin(s) are not defined in the repo (`X-Frame-Options` is intentionally omitted for preview iframes). | Owner inspects production response headers at the edge proxy and confirms approved `frame-ancestors` origins + TLS termination before enabling HSTS. |
| **NV-02** | `app.set('trust proxy', 1)` (`server.ts:66`) | Number of trusted reverse proxies between the internet and Express is unknown (no deployment manifest in repo). | Verify ingress hop count; wrong value breaks `req.ip` accuracy once IP-based rate limiting (`SEC-02`) is added (client spoofing or shared bucket). |
| **NV-03** | Dependency advisories (`package.json:26` `exceljs`, transitive `unzipper`/`uuid`; `bun.lock` present with no `package-lock.json`) | Online `npm audit` / CVE advisory feed was not queried (no network approval, and npm lockfile is absent). | Owner runs `bun audit` or generates a lockfile in CI to inspect current advisories for `exceljs`, `pdfkit`, and `express` transitive dependencies. |
| **NV-04** | Unauthenticated poster UUID read (`server/modules/event-workflow/index.ts:373-391`) | Policy ambiguity: public event posters require unauthenticated reads, but a poster uploaded for a `DRAFT` or `REJECTED` event is also readable if its UUID v4 is known (`Cache-Control: private`). | Owner confirms whether draft/unapproved event posters require auth gating or if unguessable UUID v4 URLs are acceptable. |
| **NV-05** | Deferred production database & RBAC invariants (`DATA_SOURCE_MODE=mock`) | Real database schema, RLS/row ownership rules, unique `registrationNumber` constraints, transactional writes, email verification, and multi-replica session store do not exist yet. | Validate schema constraints, RLS policies, and migration tests during Stage 15 database implementation before production go-live. |
| **NV-06** | Legacy CI test gate & metadata drift (`npm test`: 34/115 fail across 12 legacy suites; `index.html:7,9`; `server.ts:84`) | Superseded multi-branch fixtures block `npm test` from serving as a green CI merge/security gate; `index.html` and `/api/v1/health` still show legacy labels. | Update or archive the 12 legacy test suites so `npm test` and `npm run test:security` both pass cleanly in CI. |

---

### 6.3 Rejected / Disproved Leads

| ID | Candidate Lead Investigated | Verdict | Defeating Control & Exact Location |
| --- | --- | --- | --- |
| **REJ-01** | Principal activation code replay after password setup | **Rejected** | `updateAccountPassword` clears `activationCredentialHash: null`, sets `mustSetPassword: false`, and transitions `accountStatus` to `ACTIVE` (`server/repositories/mock/identity-store.ts:435-436`). |
| **REJ-02** | DOM XSS via `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `eval`, `new Function`, or `document.write` | **Rejected** | Repository grep across `src/` and `server/` returned **0 executable occurrences**. React auto-escaping handles all dynamic text rendering. |
| **REJ-03** | Persistent XSS / token theft from `localStorage` or `sessionStorage` | **Rejected** | Zero executable storage calls; session token is stored strictly in React `useRef` (`src/modules/identity/AuthContext.tsx:42`). |
| **REJ-04** | Cross-student registration read/edit/cancel, member-level shortlisting tamper, or non-selected export leak | **Rejected** | `server/modules/event-registration/index.ts` enforces owner read (`:995`), blocks `PUT/PATCH/DELETE` (`:1019-1021`), enforces `PENDING`-only owner cancel (`:1039-1044`), rejects member-level decisions (`:1110-1119`), verifies home-college scope (`:1141-1148`), locks decisions post-final-list (`:1151-1159`), and exports strictly `SELECTED` entries (`:699,:939-947`) with `Content-Disposition: attachment` (`:959`). |
| **REJ-05** | XLSX spreadsheet formula injection in final-list exports | **Rejected** | `neutralizeSpreadsheetFormula` prefixes cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` (`server/modules/event-registration/exportService.ts:22-27`). |
| **REJ-06** | LLM prompt injection, unauthorized AI mutations, or placement consent bypass via chatbot | **Rejected** | `@google/genai` is never imported in `src/` or `server/`. `server/modules/chatbot/index.ts` is strictly read-only, deterministic (`MOCK_GROUNDED_ASSISTANT`), restricted to active student-only accounts (`:122-149`), refuses mutations/private requests (`:151-216`), and applies `isOutcomeAuthorisedForPublic` (`:110-120,:263`). |
| **REJ-07** | Path traversal, wildcard CORS, or stack-trace leakage in API errors | **Rejected** | `resolveSafePath` enforces base-directory prefix containment (`server/shared/security.ts:85-92`); CORS only echoes explicit allowlisted origins (`:40-61`); `test:security` passes **8 / 8** (including malformed JSON `400`, oversized body `413`, correlation IDs, and no stack traces). |

---

## 7. Verified Positive Security Controls & Hardening Notes

- **Strong password hashing:** `scryptSync` + 16-byte random salt + `timingSafeEqual` (`server/repositories/mock/identity-store.ts:28-49`).
- **Opaque session tokens & revocation:** 32-byte `crypto.randomBytes(32).toString('base64url')`, 2-hour TTL, server-side revocation on role changes/deactivations (`server/shared/auth.ts:42-89`, `server/modules/governance/index.ts:300,343,736,797,884`).
- **Poster upload magic-byte verification:** Checks MIME allowlist, size limit (`<= 500 KB`), and binary PNG/JPEG/WEBP headers (`server/modules/event-workflow/index.ts:53-58,90-100,419-435`), serving with `nosniff`.
- **Placement private-field blocklist & dual consent:** Blocks private academic/contact/ID keys server-side (`server/modules/placements/router.ts:49-99`) and requires both `collegeAuthorised` and `studentConsentGiven` for named results (`:159-197`).
- **Repository `.gitignore` hygiene:** Ignores `.env*`, `node_modules/`, `dist/`, `build/`, and `coverage/`, keeping only `!.env.example`.

**Minor hardening notes (non-blocking):**
- `server/modules/event-registration/index.ts:70,97-102` still treats `CLUB_REPRESENTATIVE` as faculty if assigned a `collegeId` (legacy role cleanup).
- `server/modules/placements/router.ts` still contains `"Placement Officer"` naming and fallback `'sample-college-a'` scope logic from the multi-branch design.
- `server.ts:84` `/api/v1/health` reports `stage: 'stage-3-auth-mock'`; `index.html:7,9` still references `"multi-college"`.
- `src/modules/governance/v4MonitoringFixtures.ts:176-181` hardcodes `prof-plc` row status as `'Issue Detected'`.

---

## 8. Recommended Remediation Order

1. **Immediate Production Blockers (`high` / `medium` release blockers):**
   - **SEC-01:** Gate/strip hardcoded demo passwords & activation codes out of client bundles and refuse `DATA_SOURCE_MODE=mock` in production.
   - **SEC-02 & SEC-03:** Add IP/account rate limiting + backoff, migrate `scryptSync` to async `crypto.scrypt`, increase activation/invite code entropy (`>= 16` bytes), and add max failed attempts + TTL.
   - **SEC-07:** Fix `"start": "node server.ts"` by compiling server TS to JS (or converting enums to `as const` objects).
2. **Data Hygiene, Availability & Concurrency (`medium`):**
   - **SEC-05:** Stop writing raw/active invitation codes into `errorLogs` and `auditLogs`.
   - **SEC-04:** Cap/evict `posterStore` and in-memory log/notification stores.
   - **SEC-06:** Enforce atomic transactional redemption when migrating to the real database (Stage 15).
3. **Hardening & Validation Follow-Up (`low` + `needs_validation`):**
   - **SEC-08 & SEC-09:** Wire `config.requestTimeoutMs`, normalize guard errors to `401`, expand `SENSITIVE_KEY_PATTERN`, align `/api/v1/events` public browsing policy, and add dummy `scrypt` comparison on missing Principal activation accounts.
   - **NV-01 – NV-06:** Confirm edge CSP/`frame-ancestors`/HSTS, verify `trust proxy` hop count, run `bun audit` / dependency scan, decide draft poster read auth, reconcile the 12 legacy failing test suites, and author a formal `THREAT-MODEL.md`.
