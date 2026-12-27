# KLE Connect — QA Testing Strategy & Test-Suite Review Report

> **Date:** 2026-12-27
> **Skill Applied:** `qa-testing` (`SKILL.md`) + all 9 directed reference files (`00_README.md`, `01-testing-strategy.md`, `02-test-pyramid-and-feedback-loops.md`, `03-unit-tests.md`, `04-test-doubles.md`, `05-integration-and-larger-tests.md`, `06-ci-cd-quality-gates.md`, `07-checklists-and-templates.md`, `data-infrastructure-and-recovery-checks.md`)
> **Mode:** Classic non-LLM software QA review & strategy (strictly read-only — **no application or test files were modified**)
> **Baseline Suite Run:** `tsx --test "tests/**/*.test.ts"` → **23 suites, 115 tests: `81 pass`, `34 fail`, `0 skipped`, `0 todo`, duration `40.9 s` (`40,895.9 ms`)**
> **Release Quality Verdict:** **NOT RELEASE-READY (CI RED + 0% BROWSER E2E + 1 SILENT FALSE-GREEN TEST)**

---

## 1. Execution Scope, Evidence & Constraints

- **Inspected directly:** `tests/unit/v4-frontend-requirements.test.ts`, `tests/integration/prototype-auth-roles.test.ts`, `tests/security/rbac-and-headers.test.ts`, `tests/e2e/route-contract.test.ts`, `package.json`, `.github/` (absent), `server/modules/event-registration/index.ts`, plus full `tsx --test` baseline execution and failure tail (`tests/unit/stage6-calendar.test.ts:110`, `IT-PLC10`, `ST-GOV11`).
- **Constraints / unavailable inputs:** No `.git` repository (no PR diff/blame), no live browser automation (Playwright/Cypress not installed), no connected production database (`DATA_SOURCE_MODE=mock`), no CI workflow YAML (`.github/` does not exist), and no load-test environment.
- **Note on AI Chatbot scope:** Per `SKILL.md`, this classic QA review covers deterministic behavior (auth, RBAC, routing, grounding contract, refusal rules). If an external LLM provider replaces `MOCK_GROUNDED_ASSISTANT` later, LLM/RAG evaluation belongs under `$agent-llm-evals` / `$genai-security-testing`.
- Items not grounded in the uploaded reference files are marked **`external extension`**.

---

## 2. What Was Earlier (Pre-Skill Baseline)

1. **Legacy multi-branch QA snapshot:**
   - `docs/DEPLOYMENT_AND_HANDOVER.md:12` records an earlier snapshot where `104 / 104` tests passed under the superseded multi-branch, 5-role model (`sample-college-a`, `sample-college-b`, `BRANCH_PRINCIPAL`, `CLUB_REPRESENTATIVE`, `PLACEMENT_REPRESENTATIVE`).
   - Once v4.0 changed the product to a **single college** and **4 roles**, 12 legacy test suites became stale and now fail (`34 / 115` failing).
2. **Ad-hoc verification habits:**
   - Tests were named by stage (`stage3`–`stage14`) rather than risk domain or test size.
   - `tests/e2e/route-contract.test.ts` checked static JS arrays in memory while labelled `E2E`.
   - New v4.0 UI verification used `fs.readFileSync()` regex matching against raw `.tsx`/`.css` files instead of rendered behavior assertions.
   - No `.github/` CI gates, no test-size time budgets, no coverage diagnostic scripts, and no flaky-test owner/quarantine process existed.

---

## 3. What Was Implemented After Skills

### A. Prior Skills Applied in Project History
1. **`ponytail` coding skill (v4.0 frontend updates):** Single-college / 4-role visible UI cleanup, LED announcement ticker, verified-only logo carousel, Admin analytics charts + issue dialog, live `fetchMyRegistrationsApi()` wiring in AI Event Assistance, separate Event Results card, and calendar branch dropdown removal (`tests/unit/v4-frontend-requirements.test.ts` 4/4, `tests/integration/prototype-auth-roles.test.ts` 7/7).
2. **`code-review` skill (`docs/CODE_REVIEW_AUDIT_REPORT.md`):** Whole-repo two-axis audit (Standards vs. Specification) identifying 12 P0–P3 findings, including `"start": "node server.ts"` failure on Node `v22.24.0` and 34 failing legacy tests.
3. **`security-audit` skill (`docs/SECURITY_AUDIT_REPORT.md`):** Single-session read-only security audit identifying **9 confirmed** findings (3 high prod blockers, 4 medium, 2 low), **6 needs_validation** leads (no severity), and **7 rejected/disproved** leads.
4. **`database-migrations` skill (`docs/DATABASE_MIGRATION_REPORT.md`):** Expand–contract plan from mock repositories to `KLE-DATA-003` v4.0 PostgreSQL schema, `PROMPT-005` safe nullable column reference migration, testing standards audit, and 2-iteration / 40-minute escalation workflow.

### B. After the `qa-testing` Skill (This Turn)
- Applied **all 9 reference guides** (`00`–`07` + `data-infrastructure-and-recovery-checks.md`) directly to the real test suite.
- Uncovered **high-signal QA defects missed by prior reviews**:
  1. **Silent false-green registration-preservation bug** in `tests/integration/prototype-auth-roles.test.ts:254-260` (calls non-existent route `POST /api/v1/events/:eventId/registrations` and never asserts the status code!).
  2. **Mislabelled E2E suite** (`tests/e2e/route-contract.test.ts` — 41 lines, pure in-memory array equality; **0% actual browser E2E**).
  3. **Brittle source-text unit tests** (`tests/unit/v4-frontend-requirements.test.ts:93-139` and failing `tests/unit/stage6-calendar.test.ts:110`, asserting internal variable names like `inspectingIssue` and raw JSX/CSS strings).
  4. **Order-dependent shared mutable state** across `it()` blocks in `prototype-auth-roles.test.ts:56-59` (cascading failures if any earlier test fails).
  5. **Stale security test double & false confidence** in `tests/security/rbac-and-headers.test.ts:55-75,158-163` (`CLUB_REP_PRINCIPAL` legacy role, runs `NODE_ENV: 'production'` with `DATA_SOURCE_MODE: 'mock'`, scans only `src/shared/config/index.ts` instead of `dist/` or auth pages).
  6. **Feedback-loop slowness** (`40.9 s` total for in-memory mock tests, driven by synchronous `scryptSync` across ~12 test servers) and **missing `.github/` CI/CD quality gates**.
- Produced a complete **risk-first QA strategy**, **CI/CD stage matrix**, **data/recovery check plan**, and filled-out **reusable YAML templates** (`07-checklists-and-templates.md`).

---

## 4. How the Application & Test Suite Are Implemented

### 4.1 Application Runtime Under Test
- Single-server monorepo (`server.ts`): Express 4 serves `/api/v1/*` APIs and the React 19 + Tailwind CSS 4 SPA (`vite` middleware in dev; static `dist/` in prod) on `0.0.0.0:3000`.
- All persistence uses `DATA_SOURCE_MODE=mock` (`server/repositories/index.ts:11-19` fails closed with `503` for non-mock mode).
- `16` backend/frontend domain modules mirror each other across `server/modules/` and `src/modules/`.

### 4.2 Current Test Runner & Suite Inventory
- **Runner:** Node built-in `node:test` + `node:assert/strict` executed via `tsx --test` (`package.json:13-18`).
- **Scripts:** `test`, `test:unit`, `test:integration`, `test:security`, `test:a11y`, `test:e2e`.
- **Actual file breakdown (22 files → 23 test suites, 115 tests):**
  - `tests/unit/` — **6 files** (fast: ~5–36 ms per suite; e.g., `UT-V4-FE` ran in `27.1 ms`)
  - `tests/integration/` — **12 files** (spin up real Express `app.listen(0)` over `127.0.0.1` + `fetch()`; slower: ~300–1,150+ ms per suite)
  - `tests/e2e/` — **1 file** (`route-contract.test.ts` — actually a small contract check, **not** browser E2E)
  - `tests/security/` — **1 file** (`rbac-and-headers.test.ts`, 8/8 pass)
  - `tests/accessibility/` — **2 files** (`design-system`, `wcag-structure`, 11/11 pass)
- **Total wall time:** `40.9 s` (`40,895.9 ms`).
- **CI/CD automation:** **None** (`.github/` directory does not exist; no coverage script exists).

---

## 5. Existing Test-Suite Review (Leading with Critical Quality Risks)

### 5.1 Critical Defect — Silent False-Green Test (`01`, `03`)
- **Location:** `tests/integration/prototype-auth-roles.test.ts:250-260,302-309`
- **Defect:** The comment claims *"Register Vikram for a published event so historical registration preservation is tested"*, yet:
  1. Line `255` sends `POST /api/v1/events/${pubEvent.eventId}/registrations` — **a route that does not exist** (the real endpoint is `POST /api/v1/registrations` in `server/modules/event-registration/index.ts:6`).
  2. Line `255` **discards the response without asserting `status === 201`**.
  3. Line `254` wraps the call in `if (pubEvent)`, so an empty list silently skips the setup.
  4. Line `308` only checks `prinDel.status === 200` and `retentionDecisionRequired === true` — never querying registrations after deletion to prove the record survived!
- **Fix:** Call `POST /api/v1/registrations` with the documented payload, assert `res.status === 201`, capture `registrationId`, delete Vikram via Principal, then query/assert the historical registration record still exists.

### 5.2 Red Build Normalized — 34 / 115 Failing Legacy Tests (`01`, `02`, `06`)
- **Observed:** `npm test` exits `1` with **34 failures across 12 suites** (`IT-PLC10`, `ST-GOV11`, `IT-NOTIF12`, `IT-BOT13`, `ST-AUTH3`, `IT-EVT5`, `IT-WF7`, `IT-REG8`, `IT-SRT9`, `UT-REPO`, `UT-AC14`, `UT-CAL6`).
- **Impact:** Engineers cannot trust red vs. green builds (`02-test-pyramid-and-feedback-loops.md`: *"the team does not normalize red builds"*). Real regressions in active code hide inside 34 expected legacy failures.
- **Fix:** Either archive superseded multi-branch tests into a clearly excluded legacy folder or rewrite them to the approved single-college 4-role contract, with an explicit owner per suite.

### 5.3 Test Pyramid Imbalance & Mislabelled E2E (`02`, `05`)
- **Observed:** **27% unit (6 files) / 55% integration (12 files) / 4.5% "E2E" (1 file)** — and that single E2E file (`tests/e2e/route-contract.test.ts`, 41 lines) runs purely in Node memory checking module arrays. **Real browser/UI E2E coverage is 0%.**
- **Impact:** High-level user journeys (login redirect per role, student registration form submission, Principal activation modal, LED ticker pause control, mobile drawer, keyboard focus trap) have zero automated fidelity coverage.
- **Fix:** Reclassify `route-contract.test.ts` as a **contract** test (`tests/contract/`), keep unit tests fast/broad for pure rules, trim redundant integration edge-case checks down to unit tests, and add a tiny **3–5 test smoke browser E2E suite** *(external extension: Playwright)* covering critical user journeys in Release Candidate/Staging.

### 5.4 Brittle Unit Tests Asserting Source Code Text (`03-unit-tests.md`)
- **Observed:**
  - `tests/unit/v4-frontend-requirements.test.ts:93-139` reads `.tsx`/`.css` files with `fs.readFileSync()` and asserts internal implementation tokens (`inspectingIssue`, `fetchMyRegistrationsApi`, `#120606`).
  - `tests/unit/stage6-calendar.test.ts:110` fails the same way and dumps raw JSX source into test logs on failure.
- **Why brittle:** Harmless refactors (renaming `inspectingIssue` to `selectedIssue` or extracting a CSS custom property) break tests even when user-visible behavior is intact; conversely, dead/unreachable code matching a regex still passes!
- **Fix:** Test pure modules through their public APIs (`buildDynamicAnnouncementFeed`, `buildRoleMonitoringRows`, `calendarUtils`) and test UI behavior via rendered output/DOM assertions rather than regexing source text.

### 5.5 Order-Dependent Shared Mutable State (`02`, `03`, `05`)
- **Observed:** `tests/integration/prototype-auth-roles.test.ts:56-59` declares mutable `let adminToken, principalToken, professorToken, studentToken` mutated in tests 1–2 and reused in tests 3–6 on a shared in-memory app instance.
- **Why risky:** Running a single `it()` with `--test-name-pattern` or failing test 1 cascades failures into unrelated tests, hiding the true culprit.
- **Fix:** Use small per-test helper/builder functions (`createTestApp()` + `loginAs(role)`) or `beforeEach` setup so every test is standalone, isolated, and DAMP (descriptive and meaningful).

### 5.6 Test Doubles, Stale Stubs & Contract Gaps (`04-test-doubles.md`)
- **Observed:** `tests/security/rbac-and-headers.test.ts:62-75` injects a custom stub `sessionResolver` with `CLUB_REP_PRINCIPAL` (legacy role) and sets `NODE_ENV: 'production'` alongside `DATA_SOURCE_MODE: 'mock'`. Lines `158-163` scan only `src/shared/config/index.ts`, missing hardcoded demo credentials inside `src/pages/auth/{AdminAccess,StudentLogin,ProfessorLogin}Page.tsx` and the built `dist/` bundle!
- **Gap:** The in-memory fake repositories (`server/repositories/mock/*`) have **no shared contract suite** ready to run identically against the future PostgreSQL repositories (`04-test-doubles.md`: *"share assertions at the application's public port and document what the fake cannot represent"*).
- **Fix:** Update the security stub to v4.0 roles, expand the secret scan to `dist/` and auth pages, add a test asserting production rejects `DATA_SOURCE_MODE=mock`, and factor repository contract assertions so both mock and future Postgres adapters execute the same tests.

### 5.7 Feedback Loop Speed & Missing Config/Deployment Checks (`02`, `05`, `06`)
- **Observed:** Full suite takes **`40.9 s`** for mock in-memory tests (largely synchronous `scryptSync` per seeded account and login across ~12 test servers). Zero test exercises `npm start` (which fails on Node `v22.24.0` due to TypeScript `enum` syntax).
- **Fix:** Track size budgets (`small < 100 ms/test`, `medium < 5 s/suite`), lower `scrypt` cost *only* via test-only config or cache seeded hashes across test fixtures while keeping production cost unchanged *(never weaken prod hashing)*, and add a **deployment config smoke test** starting the built server artifact and probing `/api/v1/health`.

---

## 6. Risk-First QA Strategy (`01` + `02` + `05` + `data-infrastructure-and-recovery-checks.md`)

### 6.1 Behavior, Goals & Anti-Goals
- **Behavior under protection:** Single-college KLE Connect platform enabling anonymous/student event & placement discovery, student individual/team event registration, professor drafting/shortlisting/exports, principal approvals/invitations/student permanent deletion, and main-admin governance — with zero unauthorized access or private-data leaks.
- **Goals:** Fast, trusted presubmit feedback; zero false-green critical checks; contract-level parity between mock and future DB repositories; production-config smoke validation before release.
- **Anti-goals:** Chasing 100% coverage vanity metrics; duplicating every unit edge case in slow browser E2E tests; running flaky or unowned checks as PR blockers; evaluating future external LLMs inside classic unit tests.

### 6.2 Priority Risk → Layer Map

| Risk | Price of Failure | Smallest Reliable Layer | Concrete Assertion / Fixture |
| --- | --- | --- | --- |
| **Hardcoded demo credentials shipped in prod (`SEC-01`)** | **Critical** (full account takeover) | Static / build check | Scan `dist/` + assert `NODE_ENV=production` refuses `DATA_SOURCE_MODE=mock` |
| **Brute-force / weak code entropy (`SEC-02`, `SEC-03`)** | **High** (unauthorized Principal/Prof access, CPU DoS) | Integration + unit | Unit test code byte length (`>= 16` B); integration test triggers `429` + invalidation after N attempts |
| **Plaintext invite codes in logs (`SEC-05`)** | **High** (live credential leakage) | Integration | Submit valid code with wrong email; assert `errorLogs` & `auditLogs` do **not** contain raw code |
| **Concurrent invite double-redemption (`SEC-06`)** | **High** (duplicate faculty accounts) | Integration (real DB in Stage 15) | `Promise.all` with identical code → strictly `1 × 201` and `1 × 409` |
| **Cross-student privacy / non-selected export leak** | **High** (student PII breach) | Integration + unit | Owner `403` isolation; `PUT/PATCH/DELETE` `403`; export strictly `SELECTED` rows + XLSX formula prefix |
| **Historical registration lost on permanent delete** | **High** (audit/data loss) | Integration (real DB in Stage 15) | Create via `POST /api/v1/registrations`, assert `201`, delete student via Principal, assert registration row persists |
| **Broken prod startup (`npm start` fails on Node v22)** | **High** (total outage) | Release-candidate config test | Boot production JS artifact with release env vars; probe `/api/v1/health` → `200` |
| **Placement dual-consent bypass** | **High** (privacy breach) | Unit + integration | `APPROVED_NAMED` hidden unless **both** `collegeAuthorised` and `studentConsentGiven` are `true` |
| **UI role routing, focus trap, LED pause, mobile nav** | **Medium** (broken UX / a11y) | Accessibility + minimal browser E2E (3–5 flows) | Keyboard Escape/Tab checks + Playwright *(external extension)* smoke journeys |
| **Derived announcement feed / calendar drift** | **Low–Medium** (stale/duplicate notices) | Unit (differential check) | Compare incremental vs. full rebuild of `buildDynamicAnnouncementFeed` on same inputs (`data-infrastructure-and-recovery-checks.md`) |

### 6.3 Data, Infrastructure & Recovery Checks (`data-infrastructure-and-recovery-checks.md`)
- **Incremental vs. full output:** For `buildDynamicAnnouncementFeed` and `calendarUtils`, test full deterministic rebuild against mutated/deleted/expired/duplicate inputs to ensure stale items never persist or overwrite newer records.
- **SQL & adapter regression (Stage 15):** Capture query count and rows-scanned vs. rows-returned on representative volumes for `/api/v1/events`, `/api/v1/registrations/home-review`, and `/api/v1/placements` (avoid brittle full-plan text snapshots). Verify `lock_timeout = '1s'` and `CREATE INDEX CONCURRENTLY`.
- **Restart-state & observable effects:** Test killing/restarting around single-use invitation redemption and `Submit Final List` so partial failure leaves zero orphaned accounts, zero duplicate notifications, and coherent persisted status.

---

## 7. CI/CD Quality Gate Matrix (`06-ci-cd-quality-gates.md`)

*(No `.github/` pipeline exists yet — proposed configuration below.)*

| Stage | Blocking? | Checks | Target Runtime Budget | Failure Action |
| --- | --- | --- | --- | --- |
| **Local** | Dev feedback | Edited unit tests (`tsx --test`), `npm run lint` (`tsc --noEmit`) | `< 10 s` | Fix locally before opening PR |
| **Presubmit (PR)** | **Yes** | `tsc --noEmit`, `vite build`, static secret/dist scan, unit tests, hermetic contract tests, `test:security`, `test:a11y` | `< 60 s` | Block merge; report failing suite & owner |
| **Post-Submit / Nightly** | No (alert + triage) | Full integration suites (incl. real local Postgres container in Stage 15), coverage report (`80%` line / `70%` branch diagnostic), dependency audit (`bun audit`), concurrency tests | `< 5 min` | Open triage issue; bisect culprit commit |
| **Release Candidate / Staging** | **Yes** | Boot compiled production artifact (`npm start` smoke), migration up→down→up dry run + lock check, **3–5 browser E2E critical journeys**, manual exploratory QA (mobile + screen reader) | `< 10 min` | Hold release; rollback or fix forward |
| **Canary / Production** | Guardrail alert | `/api/v1/health` prober, `5xx` error rate, `401`/`403`/`429` spike alerts, latency p95, `errorLogs` severity alerts (no PII) | Continuous | Auto-rollback / kill switch on SLA breach |

**Flaky-test policy:** Never leave flaky tests in a blocking presubmit path. Quarantine only with a named owner, root-cause tag, and remediation deadline (max 1 sprint / 2-iteration escalation rule from `escalation-workflow.md`).

---

## 8. Filled-Out Reusable Templates (`07-checklists-and-templates.md`)

### 8.1 Test Strategy Summary
```yaml
feature: KLE Connect v4.0 (Single-College, 4-Role Events & Placements Platform)
owner: Project Owner / Tech Lead (TBD individual assignment)
users: [Anonymous Visitors, Students, Professors, Principal, Main Admin]
goals:
  - Catch auth, RBAC, privacy, and export defects in fast hermetic presubmit checks
  - Eliminate silent false-green tests and normalized red builds
  - Validate production startup, migrations, and critical UI journeys before go-live
anti_goals:
  - Using E2E browser tests to cover pure validation or unit edge cases
  - Chasing 100% line coverage without asserting user-visible outcomes
risks:
  - risk: Hardcoded demo credentials or mock mode reaching production
    price_of_failure: Critical (full account compromise)
    detection_layer: Static dist/ scan + production startup guard test
    mitigation: Remove client credential hints; fail closed when NODE_ENV=production && mock
  - risk: Non-atomic invite redemption or lost registrations on delete
    price_of_failure: High (duplicate faculty access / lost records)
    detection_layer: Integration concurrency & real-DB retention tests (Stage 15)
    mitigation: Single DB transaction + non-cascading FK retention policy
  - risk: Stale multi-branch suite masking real regressions
    price_of_failure: High (blind merges)
    detection_layer: Presubmit CI gate
    mitigation: Archive/rewrite 12 failing legacy suites; restore green baseline
test_layers:
  static: tsc --noEmit, vite build, dist/ secret scan, bun audit
  unit: Pure domain/helper tests (announcement feed, calendar dates, code entropy, XLSX sanitizer)
  contract: Module/route parity (reclassified route-contract.test.ts) + shared repo port suite
  integration: Hermetic API tests (isolated per-test state; real Postgres in Stage 15)
  larger_or_e2e: 3-5 critical browser smoke flows (external extension: Playwright) + prod boot smoke
  exploratory: Manual mobile viewport, NVDA/VoiceOver screen reader, edge role flows
  production_monitoring: Health prober, 5xx/429 alerts, latency p95, redacted audit/error logs
ci_stages:
  local: unit + tsc --noEmit
  presubmit: static + unit + contract + security + a11y (blocking)
  post_submit: full integration + DB concurrency + coverage diagnostic + bun audit
  release_candidate: prod build boot + migration dry-run + browser E2E + exploratory QA
  canary_or_prod: health prober + guardrail metrics + incident-derived regression tests
rollback: Revert release artifact; prefer forward-fix SQL over destructive down-migrations
open_questions:
  - Public vs. authenticated GET /api/v1/events policy
  - Permanent deletion retention vs. anonymisation policy
  - Database vendor & ORM / migration tool choice
```

### 8.2 Release Decision Snapshot (Current State)
```yaml
release: KLE Connect v4.0 Prototype
version: 0.0.0 (unversioned, no git repo)
date: 2026-12-27
owner: Project Owner
changes: v4.0 single-college 4-role frontend, LED ticker, monitoring UI, audit reports
quality_evidence:
  unit: 26/29 passing (3 legacy failures; UT-V4-FE 4/4 pass but 2 tests are brittle source regexes)
  integration: Failing — 34 total failures across 12 legacy suites; PROTOTYPE-AUTH has 1 silent false-green registration setup
  larger_tests: route-contract passes (2/2) but is in-memory only; 0% browser E2E; npm start fails on Node v22.24.0
  exploratory: Pending manual viewport & screen-reader verification
  production_readiness: HOLD (mock mode, hardcoded demo creds, no rate limiting, no CI)
known_risks:
  - Hardcoded demo passwords/activation code compiled into dist/ (SEC-01)
  - Missing rate limit / low code entropy (SEC-02, SEC-03)
  - Plaintext invite codes logged in errorLogs/auditLogs (SEC-05)
  - Unbounded in-memory stores (SEC-04)
  - Broken npm start script on Node v22.24.0 (SEC-07)
guardrail_metrics: [5xx rate, 401/403/429 rate, /api/v1/health latency, heap memory]
rollback_criteria: Any 5xx spike, auth bypass, or failed /api/v1/health smoke check
canary_plan: Preview environment only until Stage 15 DB and P0/P1 security fixes complete
post_release_monitoring: Not yet configured
decision: HOLD FOR PRODUCTION (PREVIEW ONLY)
```

---

## 9. Concrete Remediation Order & Validation Steps

1. **Fix silent false-green test immediately:** Update `tests/integration/prototype-auth-roles.test.ts:254-260,302-309` to call `POST /api/v1/registrations`, assert `201`, and verify the historical registration record still exists after Principal permanent deletion.
2. **Restore a trusted green baseline:** Archive or update the 12 failing legacy multi-branch suites so `npm test` exits `0` with assigned owners, then add `.github/workflows/ci.yml` enforcing the Stage Matrix above.
3. **Eliminate brittle tests & isolate state:** Replace `fs.readFileSync()` regex checks in `v4-frontend-requirements.test.ts` and `stage6-calendar.test.ts` with behavioral/rendered assertions; remove shared mutable token variables across `it()` blocks in `prototype-auth-roles.test.ts`.
4. **Upgrade security & contract testing:** Reclassify `tests/e2e/route-contract.test.ts` to `tests/contract/`; update `tests/security/rbac-and-headers.test.ts` to v4.0 roles; expand secret scanning to `dist/` and auth pages; add tests for `429` rate limiting, `dist/` zero demo secrets, `errorLogs` raw-code redaction, and `npm start` health check.
5. **Add real fidelity layers for Release Candidate:** Add 3–5 browser E2E smoke tests *(external extension: Playwright)* for critical flows, plus shared repository contract tests and concurrency/restart tests ready for Stage 15 PostgreSQL.
