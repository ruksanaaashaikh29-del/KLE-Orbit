# KLE Connect — Database Migration, Testing Standards & Escalation Report

> **Date:** 2026-12-27
> **Skill Applied:** `database-migrations` (`SKILL.md`) + directed reference files:
> - `database-migration.md` (`PROMPT-005` — Safe Schema Changes)
> - `TESTING_STANDARDS.md` (Test Pyramid, Coverage, F.I.R.S.T., TDD, Mocking)
> - `escalation-workflow.md` (2-iteration cap, 40-minute budget, 3-level escalation)
> **Workspace Policy:** Planning, review & documentation pass — **no application source files modified and no database provisioned**
> **Current Database State:** `DATA_SOURCE_MODE=mock` (`databaseConnected: false`; `server/repositories/index.ts:16-18` fails closed if non-mock mode is requested)
> **Readiness Verdict:** **MIGRATION PLAN READY — EXECUTION DEFERRED** (pending database vendor selection, single-college schema alignment, and `package.json` / CI test-gate restoration)

---

## 1. Execution Scope & Honesty Disclosure

- **No live database or migration runner exists yet:** There is no PostgreSQL/Supabase instance, `DATABASE_URL`, Alembic, Drizzle, Prisma, or `db-migrate` setup in the workspace.
- **No migration or rollback was executed:** Per `SKILL.md`, rollback dry runs and local migration tests are **mandatory before touching production data**, and are explicitly listed below as **pending / not executed** rather than fabricated.
- **No application code changed:** This deliverable follows the uploaded skill's planning/review workflow so schema, vendor, and retention open decisions (`KLE-DATA-003` v4.0 §12) are approved before introducing DDL or switching away from `DATA_SOURCE_MODE=mock`.
- **Source of truth inspected:** `server/repositories/index.ts`, `server/repositories/interfaces.ts` (569 lines), `server/repositories/mock/{index,identity-store,mock-data}.ts` (1,718 lines), `docs/traceability-register.md`, `public/assets/aistudio/03_Database_Design_Document_e2b7156e.md` (`KLE-DATA-003` v4.0, dated 27 Dec 2026), `package.json`, `tests/` (22 files), `docs/CODE_REVIEW_AUDIT_REPORT.md`, and `docs/SECURITY_AUDIT_REPORT.md`.

---

## 2. What Was Earlier (Pre-Skill Baseline)

1. **Deferred, in-memory multi-branch data layer:**
   - Stage 1 established typed repository interfaces (`server/repositories/interfaces.ts`) backed exclusively by in-memory JavaScript `Map`/array stores (`server/repositories/mock/*`, totaling **2,287 lines** with `interfaces.ts`).
   - All data (accounts, sessions, invitations, events, registrations, final lists, placements, notifications, audit logs, error logs, posters) resets on every server restart.
   - `docs/traceability-register.md:82` (`S15-DB-DEF`) records the project owner's explicit decision to defer persistent DB integration until the end.
2. **Superseded multi-branch & 5-role schema assumptions:**
   - Current repository interfaces still model multiple KLE branches (`CollegeRecord`, `collegeId`, `homeCollegeId`, `organisingCollegeId`, `targetCollegeId`) and legacy roles (`BRANCH_PRINCIPAL` / `isBranchPrincipal`, `CLUB_REPRESENTATIVE`, `PLACEMENT_REPRESENTATIVE`).
   - Earlier `KLE-DATA-003` v2.0 proposed `colleges` as a core table; **v4.0 (`03_Database_Design_Document_e2b7156e.md`) explicitly removes `College`/`Branch` tables and tenant keys**.
3. **Missing migration, rollback & testing controls:**
   - Zero versioned SQL/ORM migrations, zero backup/restore runbooks executed, zero `lock_timeout` / expand-contract procedures, and zero code-coverage thresholds configured in `package.json`.
   - Twelve legacy multi-branch test suites currently fail under `npm test` (81 / 115 passing, 34 failing).

---

## 3. What Was Implemented After Skills

### A. Prior Skills Applied in This Project History
1. **`ponytail` coding skill (v4.0 frontend updates):**
   - Aligned visible UI to a **single college** and **4 roles** (`Main Admin`, `Principal`, `Professor`, `Student`); removed visible branch copy and calendar branch dropdown; kept internal DTO keys compatible with the existing mock backend.
   - Added `AiAnnouncementTicker`, `VerifiedCompanyLogoStrip`, `v4MonitoringFixtures`, Admin Dashboard bar charts + Issue Detail dialog, live `fetchMyRegistrationsApi()` wiring in AI Event Assistance, and separate Approved Event Results card.
   - Added passing v4.0 tests: `tests/unit/v4-frontend-requirements.test.ts` (4/4) and `tests/integration/prototype-auth-roles.test.ts` (7/7).
2. **`code-review` skill (`docs/CODE_REVIEW_AUDIT_REPORT.md`):**
   - Produced whole-repository audit (no git repo), two-axis verdict (Standards vs. Specification), baseline triage, and 12 P0–P3 findings including the Node `v22.24.0` `"start": "node server.ts"` blocker and 34 failing legacy tests.
3. **`security-audit` skill (`docs/SECURITY_AUDIT_REPORT.md`):**
   - Produced single-session read-only security audit identifying **9 confirmed** findings (`3 high`, `4 medium`, `2 low`), **6 needs_validation** leads (no severity), and **7 rejected/disproved** leads — highlighting DB-coupled security risks (`SEC-04` unbounded in-memory stores, `SEC-05` plaintext invitation codes in logs, `SEC-06` non-atomic invitation redemption).

### B. After the `database-migrations` Skill (This Turn)
Applied every rule and reference file directed by `SKILL.md`:

| Skill Artifact | Concrete Application to KLE Connect |
| --- | --- |
| `SKILL.md` (`database-migrations`) | Defined **schema vs. backfill separation**, **expand–contract** transition from legacy multi-branch mock shapes to `KLE-DATA-003` v4.0 single-college schema, lock/index/rollback checks, immutability rule for deployed migrations, and dry-run verification gates. |
| `database-migration.md` (`PROMPT-005`) | Documented the safe **nullable column migration pattern** (`phone VARCHAR(20)`, `SET lock_timeout = '1s'`, mandatory down migration, backup prerequisite, comments, local rollback verification) and flagged the stack difference (KLE Connect uses Node/TS with no chosen ORM/Alembic yet). |
| `TESTING_STANDARDS.md` | Audited the actual **22 test files** against the 70/20/10 Test Pyramid, documented the missing `80%` line / `70%` branch coverage CI gate, evaluated F.I.R.S.T./TDD/mocking hygiene, and specified the required migration test matrix. |
| `escalation-workflow.md` | Mapped the **2-iteration cap**, **40-minute time budget**, **3-level escalation path**, and failure-log checklist directly onto KLE Connect's real open blockers (DB vendor choice, 34 legacy test failures, deletion/retention policy, and security-audit blockers). |

---

## 4. How the Application Data Layer Is Currently Implemented

### 4.1 Factory & Fail-Closed Switch (`server/repositories/index.ts`)
- `createRepositoryRegistry(mode)` returns `createMockRepositoryRegistry()` strictly when `mode === DataSourceMode.MOCK` (`server/repositories/index.ts:11-19`).
- Any other mode immediately throws `ServiceUnavailableError` (`503`): *"Production database mode is not connected in Stage 1. Set DATA_SOURCE_MODE=mock."*
- Every backend router accesses state through the **11 typed repository interfaces** in `server/repositories/interfaces.ts` (except `posterStore` in `server/modules/event-workflow/index.ts:369` and `InMemorySessionStore` in `server/shared/auth.ts:43`, which are local in-memory `Map`s outside the registry).

### 4.2 Gap Matrix: Current Mock Layer vs. Target `KLE-DATA-003` v4.0 Schema

| Domain | Current Mock Repository (`interfaces.ts`) | Target Logical Entity (`KLE-DATA-003` v4.0) | Migration Action Required |
| --- | --- | --- | --- |
| **College / Branch** | `CollegeRecord` + `collegeId` / `homeCollegeId` / `organisingCollegeId` / `targetCollegeId` | **Removed** (single college; no tenant/branch FKs) | **Expand–contract removal:** store approved organiser display text on `events`; drop branch FKs only in final contract phase |
| **Users & Auth** | `UserAccountRecord` (flat profile fields + `roles: RoleAssignment[]` + `activationCredentialHash`) | `user_accounts`, `student_profiles`, `professor_profiles`, `principal_profiles`, `role_assignments`, `auth_sessions` | **Split & constrain:** enforce 4 roles only; unique normalised `college_registration_number`; move `auth_sessions` out of memory (`InMemorySessionStore`) |
| **Onboarding Codes** | `ProfessorInvitationRecord` (**plaintext `code`**) & `activationCredentialHash` on user row | `principal_activation_credentials` (**`credential_digest`**) & `professor_invitations` (**`code_digest`**) | **Security migration (`SEC-03`/`SEC-05`/`SEC-06`):** store digests only, increase entropy, redeem inside a single DB transaction (`WHERE status = 'UNUSED'`) |
| **Events & FAQs** | `EventRecord` + embedded `pendingEditProposal` | `events`, `event_edit_proposals`, **`event_faqs`** (new) | Extract `pendingEditProposal` to table; add `registration_deadline`, `submission_deadline`, `registration_url`, `organising_college_details`, and approved-only `event_faqs` |
| **Registrations** | `EventRegistrationRecord` + `FinalListSubmissionRecord` | `event_registrations`, `team_registrations`, `team_members`, `final_list_submissions` | **No `ON DELETE CASCADE` from `user_accounts`** — preserve historical registrations after Principal permanent delete (`KLE-DATA-003` §5.2, §10) |
| **Placements** | `PlacementDriveRecord` (with embedded `stages`) + `PlacementOutcomeRecord` | **`companies`** (verified logo provenance + `hiring_through_college_verified`), `placement_records`, `placement_stages`, `placement_outcomes` | Normalize verified companies so carousel reads only verified records; enforce dual-consent check on named outcomes |
| **Results & Views** | Frontend fixture only (`SAMPLE_APPROVED_EVENT_RESULTS`); no view tracking | **`event_results`** (new), **`event_views`** (new) | Create tables; keep `event_results` separate from registrations; preserve results on account deletion |
| **Announcements** | `AnnouncementRecord` (static mock list) | `announcements` with `source_record_type` + `source_record_id` | Derive dynamically from approved source records; validate target record state before display |
| **Files / Posters** | Local `posterStore` `Map` in `event-workflow/index.ts:369` (`SEC-04`) | `stored_files` / object storage metadata | Move binary bytes to approved object storage; store metadata, checksum, size, and MIME in DB |
| **Monitoring & Logs** | `auditLogs`, `errorLogs` (unbounded arrays), `PlatformSettingsRecord` | `audit_activities`, `application_errors`, `failed_operations`, `login_activities`, `ai_interaction_logs`, `analytics_snapshots`, `platform_settings` | Separate operational tables with retention caps; never log raw invitation/activation codes (`SEC-05`) |

---

## 5. Safe Database Migration Plan (`SKILL.md` + `PROMPT-005`)

> **Important:** All SQL below is an **unexecuted reference blueprint** for when PostgreSQL (e.g., Cloud SQL / Supabase / self-hosted Postgres 14+) and a migration tool (Drizzle / Prisma / `db-migrate` / Alembic) are approved by the owner.

### 5.1 Non-Negotiable Migration Rules
1. **Separate schema changes from data backfills:** DDL runs fast with short metadata locks; data backfills run in separate batched scripts/jobs (e.g., 1,000–5,000 rows per transaction with brief sleeps).
2. **Expand–contract for breaking changes:** Never rename/drop columns or tighten constraints in a single release while old code is still running.
3. **Lock safety (`PROMPT-005`):** Set `SET lock_timeout = '1s';` and `SET statement_timeout = '5s';` at the top of online DDL migrations so stalled migrations abort cleanly instead of queueing production traffic.
4. **Large-table index rule:** Always use `CREATE INDEX CONCURRENTLY` outside a transaction block for indexes on populated tables.
5. **Immutability:** Once a migration has been applied to staging or production, **never edit it in place** — write a new forward migration instead.
6. **Mandatory backup before production DDL:** Capture a verified point-in-time snapshot (`pg_dump` / managed DB snapshot) and confirm restore instructions before running migrations.
7. **Forbidden operations:** Never drop live data, never convert non-nullable columns to nullable without approval, and never remove uniqueness/FK constraints required for data integrity (`PROMPT-005`).

### 5.2 Phased Expand–Contract Rollout Sequence (Mock → v4.0 PostgreSQL)

| Phase | Goal | Safe Operations | Rollback / Forward-Fix Strategy |
| --- | --- | --- | --- |
| **Phase 0 — Pre-Flight** | Approve vendor & baseline | Select DB provider & ORM/migration tool; resolve `KLE-DATA-003` §12 open decisions; take backup; dry-run on local Postgres container with synthetic seed | No prod impact; abort if dry run or lock timing exceeds `1s` |
| **Phase 1 — Expand (Additive Schema)** | Introduce v4.0 tables & nullable columns | Create `user_accounts`, `student_profiles`, `professor_profiles`, `principal_profiles`, `role_assignments`, `auth_sessions`, `principal_activation_credentials`, `professor_invitations`, `events`, `event_edit_proposals`, `event_faqs`, `event_registrations`, `team_registrations`, `team_members`, `companies`, `placement_records`, `event_results`, `event_views`, `announcements`, `stored_files`, `audit_activities`, `application_errors`, `failed_operations`, `login_activities`, `ai_interaction_logs`, `platform_settings` | Re-run safe down migrations (only on fresh/empty additive objects before live writes) |
| **Phase 2 — Backfill & Dual-Write** | Migrate any legacy records & verify digests | In batched jobs (separate from DDL): backfill normalised `college_registration_number`, convert any plaintext codes to digests, copy organiser display text onto `events`, create concurrent unique indexes (`CREATE UNIQUE INDEX CONCURRENTLY`) | Keep `DATA_SOURCE_MODE=mock` or feature-flag reads until row-count/checksum parity passes |
| **Phase 3 — Cutover & Verify** | Switch app traffic to DB repositories | Implement Postgres repositories matching `RepositoryRegistry` + move `posterStore` & `auth_sessions` out of memory; enable transactional invite redemption (`UPDATE ... WHERE status = 'UNUSED'`); run full integration, concurrency & security suite | Flip feature flag / revert deploy to prior commit; prefer **forward-fix** SQL over destructive down-migrations once live writes exist |
| **Phase 4 — Contract (Cleanup)** | Remove superseded multi-branch/5-role artifacts | After a verified soak window: remove legacy `CollegeRecord` / `collegeId` references, retire `BRANCH_PRINCIPAL` / `CLUB_REPRESENTATIVE` / `PLACEMENT_REPRESENTATIVE` legacy enum values, archive superseded test fixtures | Snapshot restore only if needed; retain audit/registration history |

### 5.3 Safe Nullable Column Reference Migration (`PROMPT-005` Pattern)

Adapted directly from `database-migration.md` (`PROMPT-005`: adding optional `phone VARCHAR(20)` on a ~500k-row PostgreSQL users table without exceeding a 1-second lock):

**Up migration (`0002_add_user_phone.up.sql` — unexecuted reference):**
```sql
-- Migration: 0002_add_user_phone (UP)
-- Purpose:   Add optional nullable phone column to user_accounts without rewriting existing rows.
-- Safety:    Metadata-only DDL on PostgreSQL 11+; aborts if lock wait exceeds 1s.
-- Note:      Do NOT add a non-null constraint or volatile default in this migration.
SET lock_timeout = '1s';
SET statement_timeout = '5s';

ALTER TABLE user_accounts
  ADD COLUMN IF NOT EXISTS phone VARCHAR(20) NULL;

COMMENT ON COLUMN user_accounts.phone IS
  'Optional user contact number; nullable for existing records and data minimisation.';
```

**Down / rollback migration (`0002_add_user_phone.down.sql` — unexecuted reference):**
```sql
-- Migration: 0002_add_user_phone (DOWN / ROLLBACK)
-- Purpose:   Revert additive nullable phone column added in 0002_add_user_phone.
-- Warning:   In production after live writes begin, prefer a forward-fix or backup restore
--            rather than dropping populated user data.
SET lock_timeout = '1s';
SET statement_timeout = '5s';

ALTER TABLE user_accounts
  DROP COLUMN IF EXISTS phone;
```

**Rollback test checklist (STATUS: NOT EXECUTED — no Postgres instance configured):**
- [ ] Take pre-migration backup (`pg_dump` / snapshot) and verify restore command.
- [ ] Load representative row count (or synthetic bulk dataset) into local PostgreSQL test DB.
- [ ] Apply UP migration while timing total execution and verifying `lock_timeout` <= `1s`.
- [ ] Verify existing rows have `phone IS NULL` and zero data loss.
- [ ] Run DOWN migration locally and verify table schema matches pre-migration state.
- [ ] Re-apply UP migration to confirm idempotency and forward recovery.

### 5.4 Key Constraints & Atomic Invariants Required in Stage 15

1. **Unique normalised registration number (`KLE-DATA-003` §11):** `CREATE UNIQUE INDEX CONCURRENTLY uq_student_reg_no ON student_profiles (UPPER(TRIM(college_registration_number)));`
2. **Digest-only single-use invitation redemption (`SEC-05`, `SEC-06`):** `code_digest` unique index + single transaction executing:
   - `UPDATE professor_invitations SET status = 'REDEEMED', redeemed_by = $1, redeemed_at = NOW() WHERE code_digest = $2 AND status = 'UNUSED' AND expires_at > NOW() RETURNING invitation_id;`
   - Abort/rollback account creation if `rowCount !== 1`.
3. **Strict 4-role check constraint:** `CHECK (role IN ('MAIN_ADMIN', 'PRINCIPAL', 'PROFESSOR', 'STUDENT'))` — prevents legacy/unapproved roles.
4. **Non-cascading historical retention on permanent student delete:** Use `ON DELETE SET NULL` (with approved minimal display snapshot) or soft-delete archival on `event_registrations` and `event_results` — **never `ON DELETE CASCADE`**.
5. **No multi-college tenant columns:** Verify zero `college_id` / `branch_id` foreign keys in the v4.0 schema.

---

## 6. Testing Standards Gap Audit (`TESTING_STANDARDS.md`)

### 6.1 Test Pyramid Comparison (Actual Repo vs. Standard Target)

| Layer | Standard Target | Actual Files in `tests/` | Share | Status |
| --- | --- | --- | --- | --- |
| **Unit** | **70%** | **6 files** (`config-and-validation`, `repositories`, `router-history`, `stage14-about-contact`, `stage6-calendar`, `v4-frontend-requirements`) | **27.3%** | Below target (too integration-heavy) |
| **Integration** | **20%** | **12 files** (`api-foundation`, `prototype-auth-roles`, `stage3..5`, `stage7..13`) | **54.5%** | Above target; legacy multi-branch assertions failing |
| **End-to-End** | **10%** | **1 file** (`e2e/route-contract.test.ts`) | **4.5%** | Below target (no browser Playwright/Cypress E2E) |
| **Security** *(cross-cutting)* | Required | **1 file** (`security/rbac-and-headers.test.ts`) | **4.5%** | Passing (`8/8`) |
| **Accessibility** *(cross-cutting)* | Required | **2 files** (`design-system`, `wcag-structure`) | **9.1%** | Passing (`11/11`) |
| **Total** | **100%** | **22 files** (`81/115` tests pass; `34` fail in 12 legacy suites) | **100%** | **CI gate currently red** |

### 6.2 Coverage, F.I.R.S.T., TDD & Mocking Compliance

| Standard | Required Threshold / Rule | Current Repository Reality | Action Needed |
| --- | --- | --- | --- |
| **Line Coverage** | `>= 80%` (CI merge blocker) | **Not configured** (no `c8` / `istanbul` / `node --experimental-test-coverage` gate in `package.json`) | Add coverage script & CI threshold check |
| **Branch Coverage** | `>= 70%` (CI merge blocker) | **Not configured** | Enable branch threshold alongside line threshold |
| **Fast** | Millisecond unit runs | Unit tests run fast (`tsx --test`) | Keep DB integration tests separated from unit command |
| **Isolated** | Independent, reset state between tests | Mock stores recreated per test app factory | Wrap DB integration tests in rolled-back transactions / isolated test schemas |
| **Repeatable** | Zero flaky / stale failures | **Failing** — 34 legacy multi-branch assertions fail deterministically | Update/retire the 12 superseded multi-branch test suites |
| **Self-validating** | Automated pass/fail exit codes | Yes (`tsx --test` exits `0`/`1`) | Add `npm start` smoke check + migration up/down test script |
| **Timely / TDD** | Write failing tests before implementation | Applied for v4.0 checks; not yet written for future DB repositories | Write contract tests for Postgres repositories *before* swapping `DATA_SOURCE_MODE` |
| **Mocking Rules** | Mock boundaries only (DB/Network/FS/Time) | Appropriate during mock-only phase | Once Stage 15 DB lands, test real SQL/constraints against a local test DB rather than mocking SQL |

### 6.3 Mandatory Migration Verification Test Matrix (For Stage 15)
- **Up → verify → Down → verify → Up** round-trip test against a disposable local PostgreSQL instance.
- **Lock-duration test:** Confirm `lock_timeout = '1s'` succeeds on populated synthetic data without blocking reads.
- **Unique constraint test:** Duplicate `college_registration_number` (differing only in case/whitespace) must reject with conflict (`409`).
- **Concurrency test (`SEC-06`):** Parallel `Promise.all` redemption of one invitation code must yield strictly **1 × `201`** and **1 × `409`**.
- **Retention test:** Principal permanent delete of a student account must **preserve** linked `event_registrations` and `event_results` rows.
- **Security log test (`SEC-05`):** Assert `errorLogs` / `auditLogs` contain **zero raw invitation or activation codes**.

---

## 7. Escalation Workflow Operationalization (`escalation-workflow.md`)

To prevent wasted retry loops during the Stage 15 migration and legacy test cleanup, KLE Connect adopts the uploaded workflow verbatim:

- **Strict 2-iteration cap:** Initial attempt (`10m`) → Round 1 self-fix (`10m`) → Round 2 self-fix (`10m`) → Escalation prep (`10m`). **Hard stop at 40 minutes** — never attempt a 3rd blind retry.
- **Escalation path:**
  - **Level 1 (Self-Help):** Log incident (hallucination, ambiguous prompt, missing context, or architecture mismatch), decide manual fix vs. prompt rework vs. escalate.
  - **Level 2 (Mentor / Team Lead):** Escalate when unresolved past Level 1 or `> 1 hour` spent, using the standard message template with failure log link.
  - **Level 3 (Tech Lead / Architect):** Escalate for DB vendor choice, schema redesign, RLS/security compliance, or fundamental pattern mismatch.
- **Current KLE Connect items that warrant Level 2/3 decisions rather than repeated AI retries:**
  1. **Database vendor & migration tool selection** (Level 3 Architect — `KLE-DATA-003` §12: PostgreSQL provider + Drizzle vs. Prisma vs. SQL migrations vs. Alembic).
  2. **Permanent deletion retention/anonymisation rule** (Level 3 Architect / Owner — soft-delete vs. nullable FK with historical snapshot).
  3. **Email uniqueness, registration-number normalisation & public `/api/v1/events` policy** (Level 2/3 Product Owner — unambiguous spec needed before writing unique indexes or auth tests).
  4. **Reconciling the 12 failing legacy multi-branch suites** (Level 2 Mentor/Lead — approve archiving superseded multi-branch tests vs. rewriting to v4.0 single-college fixtures).

---

## 8. Summary of Immediate Next Steps (Recommended Order)

1. **Resolve Open Decisions (`Level 2/3`):** Confirm database vendor, migration tool, registration-number normalisation, student-deletion retention method, and `/api/v1/events` public-read policy.
2. **Fix Pre-Migration Operational & Security Blockers:** Resolve `package.json` `"start"` (`SEC-07`), strip hardcoded demo credentials from prod builds (`SEC-01`), add rate limiting + higher code entropy (`SEC-02`/`SEC-03`), stop logging raw invite codes (`SEC-05`), and cap in-memory stores (`SEC-04`).
3. **Restore Green Testing Gate & Add Coverage:** Archive/update the 12 failing legacy test suites, add `>= 80%` line / `>= 70%` branch coverage checks, and add unit tests to move toward the 70/20/10 Test Pyramid.
4. **Execute Expand–Contract Migration (TDD):** Write migration up/down scripts + local rollback/concurrency tests first against a disposable PostgreSQL instance, verify `lock_timeout <= 1s` and backup/restore, then cut over `server/repositories/index.ts` from `mock` to persistent storage.
