# KLE Connect — Deployment Readiness, Rollback & Administrator Handover Guide (Stage 17)

> **Release Decision: PREVIEW READY / PRODUCTION HOLD**
>
> **Do NOT treat this build as a live institutional production deployment yet.** Per project owner direction, **Stage 15 (persistent database integration) is deferred to the end**. All runtime storage, authentication sessions, notifications, support enquiries, and the Student AI Chatbot currently run on simulated in-memory providers (`DATA_SOURCE_MODE=mock`).

---

## 1. Current Verified Environment (Preview / Staging Only)
- **Runtime:** Express API + Vite frontend (`React 19`, `TypeScript`, `Tailwind CSS 4`, `Node v22.24.0`).
- **Build:** `npm run build` succeeds cleanly (output in `dist/`).
- **Automated checks:** `tsc --noEmit` (0 errors) and `npm test` (**104 / 104 passed across 21 suites**).
- **Preview host:** Managed on port `3000` (`GET /` returns `200`, `GET /api/v1/health` returns `200` with `dataSourceMode: "mock"`, `databaseConnected: false`, `registeredModules: 16`).
- **Security headers verified:** `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Powered-By` disabled, no wildcard CORS for untrusted origins.

---

## 2. Production Blockers That Must Be Resolved Before Go-Live
1. **Persistent Database & Migrations (Stage 15 deferred):**
   - Select and approve the database provider (e.g., Cloud SQL PostgreSQL or Supabase PostgreSQL) and schema proposed in Stage 15.
   - Replace in-memory mock repositories (`DATA_SOURCE_MODE=mock`) with persistent repositories, transactions, foreign keys, unique partial indexes, and DB-backed `auth_sessions`.
   - Verify data durability across server restarts.
2. **Production Node Startup Script (`ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX`):**
   - Under `Node v22.24.0`, running `node server.ts` directly without a transform loader fails on TypeScript `enum` syntax (`server/shared/types.ts`).
   - Before standalone production deployment, either compile the server to JavaScript during the build step or run with `tsx server.ts` / `node --experimental-transform-types server.ts`.
3. **Remove Mock Test Credentials & Demo Hints:**
   - Remove the simulated demo credential hints from `src/pages/auth/StudentLoginPage.tsx` and `src/pages/auth/ProfessorLoginPage.tsx` (currently compiled into `dist/assets/*.js`).
   - Remove the `MOCK_DEMO_CREDENTIAL` fallback (`KleMock!2026`) in `server/repositories/mock/identity-store.ts`.
   - Replace mock accounts with real institutional accounts and an approved authentication method.
4. **Approved Institutional Details & External Providers:**
   - Custom production domain & HTTPS TLS termination (none invented here).
   - Official KLE logo asset (`CLIENT_CONFIG.officialLogoUrl`, currently `null`).
   - Official support contact details (`CLIENT_CONFIG.officialSupportContact`, currently `null`).
   - Approved file storage for uploaded event posters and XLSX/PDF exports.
   - Optional: Approved AI provider + server-side API key (`GEMINI_API_KEY`) for live chatbot grounding.
   - Optional: Approved transactional email/SMS provider (`EMAIL_PROVIDER_API_KEY`, `EMAIL_FROM_ADDRESS`) and backend support-ticket endpoint for `/contact`.
5. **Transitive Dependency Upgrades & Manual QA:**
   - Review/upgrade `exceljs` transitive advisories (`unzipper@0.10.14`, `uuid@8.3.2`) — not reachable in current write-only XLSX export, but recommended before launch.
   - Complete live browser screen-reader checks (NVDA/VoiceOver), physical phone/tablet viewport testing, and real-database load tests.

---

## 3. Production Environment Variables (Server-Side Only — Never Prefix Secrets with `VITE_`)
Reference `.env.example` for the complete list:
- `NODE_ENV=production`
- `PORT=3000`
- `APP_URL=<approved HTTPS origin>`
- `LOG_LEVEL=info`
- `DATA_SOURCE_MODE=<approved persistent mode once Stage 15 completes>`
- `AUTH_MODE=<approved auth mode>`
- `CORS_ALLOWED_ORIGINS=<comma-separated approved origins only>`
- `DATABASE_URL` / `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` *(when Stage 15 provider is approved)*
- `GEMINI_API_KEY` *(optional, server-side only, if live AI provider is approved)*
- `EMAIL_PROVIDER_API_KEY`, `EMAIL_FROM_ADDRESS` *(optional, if email delivery is approved)*

---

## 4. Health Checks & Logging
- **Health endpoint:** `GET /api/v1/health` — returns `{ status: "ok", dataSourceMode, databaseConnected, authMode, registeredModules }` with `X-Request-Id` correlation ID and zero secrets or PII.
- **Module inventory:** `GET /api/v1/meta/modules` — lists all 16 structural module boundaries.
- **Structured logging:** Server logs emit JSON entries with correlation IDs and automatic redaction of secrets, tokens, and roll numbers (`server/shared/logger.ts`).
- **Error handling:** Malformed JSON returns `400 INVALID_JSON`, oversized bodies return `413 PAYLOAD_TOO_LARGE`, unknown routes return `404`, and unexpected errors return `500` with correlation ID and zero stack traces.

---

## 5. Backup & Recovery Plan (To Activate in Stage 15)
1. **Database backups:** Enable automated daily snapshots plus point-in-time recovery (PITR) on the selected PostgreSQL provider (minimum 30-day retention recommended, subject to KLE policy).
2. **Schema migrations:** Keep versioned SQL/Drizzle migrations in source control; take a pre-migration snapshot before every production migration.
3. **File storage:** Back up event posters and submitted final-list exports alongside database records (or enable object versioning).
4. **Restore drill:** Periodically restore a snapshot into an isolated staging database and verify row counts, FK integrity, and `GET /api/v1/health`.

---

## 6. Rollback Procedure
1. **Immediate traffic cutback:** Revert hosting revision/deployment to the last verified healthy release artifact.
2. **Verify health:** Confirm `GET /api/v1/health` returns `200 OK` and run the smoke checklist below (`/` SPA load, student login, events listing, role gating `401`/`403`).
3. **Database rollback (after Stage 15):** Avoid destructive down-migrations in production; prefer forward-fix patches or restore the pre-migration snapshot in an emergency.
4. **Incident record:** Record the correlation IDs (`X-Request-Id`), affected timestamp window, and root cause before re-deploying.

---

## 7. Production Smoke-Test Checklist (Run After Every Release)
- [ ] `GET /` returns `200` and `<title>KLE Connect</title>`.
- [ ] `GET /api/v1/health` returns `200` with `databaseConnected: true` *(post-Stage 15)* and expected `dataSourceMode`.
- [ ] Unauthenticated `GET /api/v1/events` returns `401`.
- [ ] Student portal login rejects staff accounts (`403`) and staff portal login rejects student accounts (`403`).
- [ ] Student can view approved events, calendar, placements, notifications, and chatbot; blocked (`403`) from `/api/v1/admin/overview`, `/api/v1/professor/*`, and `/api/v1/principal/*`.
- [ ] Professor can manage own-branch events only and submit/edit proposals.
- [ ] Branch Principal can approve/reject own-branch submissions only; blocked (`403`) from Main Admin controls.
- [ ] Main Admin can access `/api/v1/admin/overview`, branches, users, and audit logs; blocked (`403`) from Principal event approvals.
- [ ] Placement Officer can manage assigned-branch drives and authorised outcomes; private student fields rejected (`400`).
- [ ] Confirm zero demo passwords/test accounts remain visible in the frontend bundle or active in the database.

---

## 8. Administrator Handover & Basic Operating Guide
- **Role separation (strictly enforced on backend):**
  - **Student:** Browse approved events, calendar, placements; register individually or as team leader; track `My Registrations` & cancel while `Pending`; receive notifications; use read-only AI Chatbot.
  - **Professor / Teacher:** Create/edit own-branch events; submit for Principal approval; propose major edits to published events; review/shortlist home-college registrations; click **Submit Final List** to forward selected entries; download selected-only XLSX/PDF lists for own-hosted events.
  - **Branch Principal:** Access `/dashboard/principal` and `/principal/event-approvals`; approve/reject/request corrections for own-branch events and own-branch professor access requests.
  - **Placement Officer:** Access `/dashboard/placement-officer` (`/placements/manage`); manage branch placement drives and outcomes (never marks, marksheets, personal contacts, addresses, or private documents).
  - **Main Admin:** Access `/admin`; manage branches, user account status and explicit role assignments, cross-branch professor access requests, and read-only audit logs. *(Intentionally separate from Branch Principal event approvals.)*
- **Routine operations:**
  - Review pending professor access requests promptly within the branch/admin dashboard.
  - Never share credentials or assign `SUPER_ADMIN` alongside `isBranchPrincipal`.
  - Check `audit_logs` in the Main Admin dashboard after sensitive access or branch updates.
  - Use the correlation ID shown on error responses to trace issues in server logs.
