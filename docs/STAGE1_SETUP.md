# KLE Connect — Stage 1 Setup & Run Guide

## Overview
Stage 1 establishes the **React 19 + TypeScript + Vite 8 + Express 4** project infrastructure, modular folder boundaries, configuration templates, structured logging, centralised error handling, mock repository interfaces, API conventions, routing/Back-button foundation, and automated testing suite.

> **Important:** No production database is connected in Stage 1 (`DATA_SOURCE_MODE=mock`). Authentication, data persistence, AI extraction, AI assistants, and email delivery are **not implemented yet**.

## Approved Stage 0 Decisions Applied
1. Source-of-truth documents: `00_INDEX.md` through `06_Workflow_Document.md` plus `KLE_Campus_Frontend_Design_Reference_Updated.html` (read from `public/assets/aistudio/`).
2. Approved runtime stack: **React + TypeScript + Express** (mock repositories until the final DB stage).
3. Approved scope boundaries:
   - 3-card introduction page (`/`) and inner-page `← Back` navigation (hidden on `/` and `/login`).
   - Release 1 strictly **information-only** (no event registration, participant collection, or deadline/external registration links).
   - **5 PRD roles**: `STUDENT`, `TEACHER`, `CLUB_REPRESENTATIVE`, `PLACEMENT_REPRESENTATIVE`, `SUPER_ADMIN`.
   - **Aggregate / anonymised placement outcomes** by default (`disclosureStatus: ANONYMISED`).

## Environment Variables
Copy `.env.example` to `.env` for local development. Never commit real secrets.
- `PORT` — server port (default `3000`).
- `DATA_SOURCE_MODE` — must remain `mock` during Stage 1.
- `AUTH_MODE` — `mock` until KLE confirms its official authentication method.
- `LOG_LEVEL` — `debug` | `info` | `warn` | `error`.
- `CORS_ALLOWED_ORIGINS` — comma-separated allowlist (empty = same-origin only).

## Available Commands
- `npm run dev` — starts Express API + Vite dev middleware on port `3000`.
- `npm run build` — compiles the frontend bundle to `dist/`.
- `npm run lint` — runs TypeScript type checking (`tsc --noEmit`).
- `npm test` — executes the full `node:test` suite via `tsx`.
- Individual suites: `npm run test:unit`, `npm run test:integration`, `npm run test:security`, `npm run test:a11y`, `npm run test:e2e`.

## API Conventions
- Base prefix: `/api/v1`
- Correlation ID header: `X-Request-Id`
- Success envelope: `{ success: true, data, meta: { correlationId, timestamp, dataSourceMode, simulated } }`
- Error envelope: `{ success: false, error: { code, message, correlationId, details? } }`
- Stage 1 feature routes return `401` (unauthenticated), `403` (insufficient role), or `501 NOT_IMPLEMENTED` (authorised foundation boundary).
