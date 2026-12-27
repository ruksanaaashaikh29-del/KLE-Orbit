import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createApiApp } from '../../server.ts';
import { loadConfig } from '../../server/shared/config.ts';
import { Logger } from '../../server/shared/logger.ts';

let server: http.Server;
let baseUrl: string;
let tempDir: string;
const SEED_PASSWORD = process.env.MOCK_SEED_PASSWORD ?? 'KleMock!2026';
const TEST_SETUP_SECRET = crypto.randomBytes(24).toString('hex');
const TEST_ADMIN_EMAIL = 'test.owner@kle-sample.edu';
const TEST_ADMIN_PASSWORD = `Owner-${crypto.randomBytes(12).toString('hex')}`;

async function api(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {},
) {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const json = (await res.json()) as { success: boolean; data?: any; error?: { message: string } };
  return { status: res.status, json };
}

async function login(portal: 'student' | 'professor' | 'admin', email: string, password = SEED_PASSWORD) {
  return api('/api/v1/identity/login', {
    method: 'POST',
    body: { portal, email, password },
  });
}

before(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kle-proto-auth-'));
  const { app } = createApiApp({
    config: loadConfig({
      NODE_ENV: 'test',
      DATA_SOURCE_MODE: 'mock',
      LOG_LEVEL: 'error',
      ENABLE_MAIN_ADMIN: 'true',
      FIRST_ADMIN_SETUP_SECRET: TEST_SETUP_SECRET,
      ADMIN_BOOTSTRAP_STATE_PATH: path.join(tempDir, 'main-admin-state.json'),
    }),
    logger: new Logger('error', () => {}),
  });
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('PROTOTYPE-AUTH: Single-College 4-Role Authentication, Onboarding & Governance', () => {
  let adminToken: string;
  let principalToken: string;
  let professorToken: string;
  let studentToken: string;

  it('enforces private Main Admin portal (blocked 403 on public Professor Sign In)', async () => {
    const setup = await api('/api/v1/identity/admin-setup', {
      method: 'POST',
      body: {
        setupSecret: TEST_SETUP_SECRET,
        fullName: 'Test Sole Main Admin',
        email: TEST_ADMIN_EMAIL,
        password: TEST_ADMIN_PASSWORD,
        confirmPassword: TEST_ADMIN_PASSWORD,
      },
    });
    assert.equal(setup.status, 201);

    const blocked = await login('professor', TEST_ADMIN_EMAIL, TEST_ADMIN_PASSWORD);
    assert.equal(blocked.status, 403);

    const allowed = await login('admin', TEST_ADMIN_EMAIL, TEST_ADMIN_PASSWORD);
    assert.equal(allowed.status, 200);
    adminToken = allowed.json.data.token;

    // Non-admins blocked from private admin login
    const profBlocked = await login('admin', 'professor.demo@kle-sample.edu');
    assert.equal(profBlocked.status, 403);
    const prinBlocked = await login('admin', 'principal.demo@kle-sample.edu');
    assert.equal(prinBlocked.status, 403);
    const stuBlocked = await login('admin', 'student.demo@kle-sample.edu');
    assert.equal(stuBlocked.status, 403);
  });

  it('authenticates Principal and Professor on shared Professor Sign In', async () => {
    const prin = await login('professor', 'principal.demo@kle-sample.edu');
    assert.equal(prin.status, 200);
    principalToken = prin.json.data.token;

    const prof = await login('professor', 'professor.demo@kle-sample.edu');
    assert.equal(prof.status, 200);
    professorToken = prof.json.data.token;

    const stu = await login('student', 'student.demo@kle-sample.edu');
    assert.equal(stu.status, 200);
    studentToken = stu.json.data.token;
  });

  it('activates a pending Principal with one-time credential and rejects reuse', async () => {
    const act = await api('/api/v1/identity/principals/activate', {
      method: 'POST',
      body: {
        email: 'principal.new@kle-sample.edu',
        activationCode: 'KLE-PRIN-ACT-2026',
        password: 'NewPrincipal!2026',
      },
    });
    assert.equal(act.status, 200);
    assert.ok(act.json.data.token);

    // Reusing the one-time credential must fail
    const reuse = await api('/api/v1/identity/principals/activate', {
      method: 'POST',
      body: {
        email: 'principal.new@kle-sample.edu',
        activationCode: 'KLE-PRIN-ACT-2026',
        password: 'AnotherPassword!2026',
      },
    });
    assert.notEqual(reuse.status, 200);
  });

  it('validates single-use Professor invitation codes (expired, revoked, email mismatch, reuse, post-code approval)', async () => {
    // Expired
    const expired = await api('/api/v1/identity/professors/redeem-invitation', {
      method: 'POST',
      body: {
        fullName: 'Expired Prof',
        email: 'expired.prof@kle-sample.edu',
        invitationCode: 'KLE-INV-EXP003',
        password: 'ProfPassword!2026',
      },
    });
    assert.equal(expired.status, 400);

    // Revoked
    const revoked = await api('/api/v1/identity/professors/redeem-invitation', {
      method: 'POST',
      body: {
        fullName: 'Revoked Prof',
        email: 'revoked.prof@kle-sample.edu',
        invitationCode: 'KLE-INV-REV004',
        password: 'ProfPassword!2026',
      },
    });
    assert.equal(revoked.status, 400);

    // Email mismatch
    const mismatch = await api('/api/v1/identity/professors/redeem-invitation', {
      method: 'POST',
      body: {
        fullName: 'Wrong Email',
        email: 'wrong.person@kle-sample.edu',
        invitationCode: 'KLE-INV-ALPHA1',
        password: 'ProfPassword!2026',
      },
    });
    assert.equal(mismatch.status, 400);

    // Valid redemption -> PENDING awaiting Principal approval
    const valid = await api('/api/v1/identity/professors/redeem-invitation', {
      method: 'POST',
      body: {
        fullName: 'Dr. Rajesh Patil',
        email: 'rajesh.patil@kle-sample.edu',
        staffId: 'KLE-FAC-109',
        invitationCode: 'KLE-INV-ALPHA1',
        password: 'ProfPassword!2026',
      },
    });
    assert.equal(valid.status, 201);
    assert.equal(valid.json.data.accountStatus, 'PENDING');
    assert.equal(valid.json.data.invitationStatus, 'REDEEMED');

    // Cannot reuse redeemed code
    const reuse = await api('/api/v1/identity/professors/redeem-invitation', {
      method: 'POST',
      body: {
        fullName: 'Dr. Rajesh Patil',
        email: 'rajesh.patil2@kle-sample.edu',
        invitationCode: 'KLE-INV-ALPHA1',
        password: 'ProfPassword!2026',
      },
    });
    assert.equal(reuse.status, 409);

    // Pending Professor cannot log in yet
    const loginPending = await login('professor', 'rajesh.patil@kle-sample.edu', 'ProfPassword!2026');
    assert.equal(loginPending.status, 403);

    // Principal approves post-code request -> Professor can now log in
    const requestId = valid.json.data.requestId;
    const approve = await api(`/api/v1/identity/professor-requests/${requestId}/review`, {
      method: 'POST',
      token: principalToken,
      body: { decision: 'APPROVE', reviewNote: 'Verified staff ID' },
    });
    assert.equal(approve.status, 200);

    const loginApproved = await login('professor', 'rajesh.patil@kle-sample.edu', 'ProfPassword!2026');
    assert.equal(loginApproved.status, 200);
  });

  it('allows Principal to generate and revoke single-use Professor invitations', async () => {
    const created = await api('/api/v1/principal-dashboard/invitations', {
      method: 'POST',
      token: principalToken,
      body: {
        invitedName: 'Prof. Kavita Nair',
        invitedEmail: 'kavita.nair@kle-sample.edu',
        staffId: 'KLE-FAC-222',
      },
    });
    assert.equal(created.status, 201);
    const invId = created.json.data.invitation.invitationId;

    const revoked = await api(`/api/v1/principal-dashboard/invitations/${invId}/revoke`, {
      method: 'POST',
      token: principalToken,
    });
    assert.equal(revoked.status, 200);
    assert.equal(revoked.json.data.invitation.status, 'REVOKED');
  });

  it('enforces student signup with unique registration number and blocks deactivated logins', async () => {
    const signup = await api('/api/v1/identity/students/signup', {
      method: 'POST',
      body: {
        fullName: 'Vikram Joshi',
        registrationNumber: 'KLE2026CS099',
        course: 'B.E. Computer Science',
        email: 'vikram.joshi@kle-sample.edu',
        password: 'StudentPassword!2026',
      },
    });
    assert.equal(signup.status, 201);
    const vikramToken = signup.json.data.token;
    const vikramId = signup.json.data.user.userId;

    // Duplicate registration number (case-insensitive) -> 409
    const dupReg = await api('/api/v1/identity/students/signup', {
      method: 'POST',
      body: {
        fullName: 'Duplicate User',
        registrationNumber: 'kle2026cs099',
        course: 'B.E. Computer Science',
        email: 'dup.reg@kle-sample.edu',
        password: 'StudentPassword!2026',
      },
    });
    assert.equal(dupReg.status, 409);

    // Pre-seeded deactivated student cannot log in
    const deactSeed = await login('student', 'priya.desai@kle-sample.edu');
    assert.equal(deactSeed.status, 403);

    // Register Vikram for a published event so historical registration preservation is tested
    const eventsRes = await api('/api/v1/events', { token: vikramToken });
    assert.equal(eventsRes.status, 200);
    const pubEvent = eventsRes.json.data.events?.[0];
    if (pubEvent) {
      await api(`/api/v1/events/${pubEvent.eventId}/registrations`, {
        method: 'POST',
        token: vikramToken,
        body: { participationMode: 'INDIVIDUAL' },
      });
    }

    // Professor can update & deactivate student, session revoked immediately
    const profUpdate = await api(`/api/v1/professor-manage/students/${vikramId}`, {
      method: 'PATCH',
      token: professorToken,
      body: { accountStatus: 'DEACTIVATED' },
    });
    assert.equal(profUpdate.status, 200);
    assert.equal(profUpdate.json.data.student.accountStatus, 'DEACTIVATED');

    const meAfterDeact = await api('/api/v1/identity/me', { token: vikramToken });
    assert.equal(meAfterDeact.status, 401);

    // Permanent student deletion: Professor 403, Main Admin 403, Student 403, Principal 200 (with confirmDelete)
    const profDel = await api(`/api/v1/professor-manage/students/${vikramId}`, {
      method: 'DELETE',
      token: professorToken,
    });
    assert.equal(profDel.status, 403);

    const adminDel = await api(`/api/v1/admin/users/${vikramId}`, {
      method: 'DELETE',
      token: adminToken,
    });
    assert.equal(adminDel.status, 403);

    const stuDel = await api(`/api/v1/principal-dashboard/students/${vikramId}`, {
      method: 'DELETE',
      token: studentToken,
      body: { confirmDelete: true },
    });
    assert.equal(stuDel.status, 403);

    // Principal without confirmation -> 400
    const noConfirm = await api(`/api/v1/principal-dashboard/students/${vikramId}`, {
      method: 'DELETE',
      token: principalToken,
      body: {},
    });
    assert.equal(noConfirm.status, 400);

    // Principal WITH confirmation -> 200 & preserves historical registrations
    const prinDel = await api(`/api/v1/principal-dashboard/students/${vikramId}`, {
      method: 'DELETE',
      token: principalToken,
      body: { confirmDelete: true },
    });
    assert.equal(prinDel.status, 200);
    assert.equal(prinDel.json.data.retentionDecisionRequired, true);
  });

  it('grants Professors direct placement management and isolates admin/principal endpoints', async () => {
    const profPlacements = await api('/api/v1/placements/manage/overview', { token: professorToken });
    assert.equal(profPlacements.status, 200);

    const stuPlacements = await api('/api/v1/placements', { token: studentToken });
    assert.equal(stuPlacements.status, 200);

    // Strict RBAC isolation
    assert.equal((await api('/api/v1/admin/overview', { token: principalToken })).status, 403);
    assert.equal((await api('/api/v1/admin/overview', { token: professorToken })).status, 403);
    assert.equal((await api('/api/v1/admin/overview', { token: studentToken })).status, 403);
    assert.equal((await api('/api/v1/principal-dashboard', { token: professorToken })).status, 403);
    assert.equal((await api('/api/v1/principal-dashboard', { token: studentToken })).status, 403);
    assert.equal((await api('/api/v1/professor-manage/students', { token: studentToken })).status, 403);

    // Main Admin 8 governance sections reachable
    for (const ep of [
      '/api/v1/admin/overview',
      '/api/v1/admin/users',
      '/api/v1/admin/invitations',
      '/api/v1/admin/analytics',
      '/api/v1/admin/monitoring',
      '/api/v1/admin/error-logs',
      '/api/v1/admin/audit-logs',
      '/api/v1/admin/settings',
    ]) {
      const r = await api(ep, { token: adminToken });
      assert.equal(r.status, 200, `Expected 200 for ${ep}, got ${r.status}`);
    }
  });
});
