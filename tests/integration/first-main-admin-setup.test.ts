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

interface ApiResponse {
  status: number;
  json: { success: boolean; data?: any; error?: { code: string; message: string } };
}

async function startTestServer(envOverrides: NodeJS.ProcessEnv) {
  const { app } = createApiApp({
    config: loadConfig({
      NODE_ENV: 'test',
      DATA_SOURCE_MODE: 'mock',
      LOG_LEVEL: 'error',
      ...envOverrides,
    }),
    logger: new Logger('error', () => {}),
  });

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const api = async (
    urlPath: string,
    options: { method?: string; token?: string; body?: unknown } = {},
  ): Promise<ApiResponse> => {
    const headers: Record<string, string> = {};
    if (options.token) headers.Authorization = `Bearer ${options.token}`;
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${baseUrl}${urlPath}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const json = (await res.json()) as ApiResponse['json'];
    return { status: res.status, json };
  };

  const close = () => new Promise<void>((resolve) => server.close(() => resolve()));
  return { server, baseUrl, api, close };
}

describe('FIRST-MAIN-ADMIN: One-Time Setup, Exclusivity, RBAC & Public Access', () => {
  const SEED_PASSWORD = process.env.MOCK_SEED_PASSWORD ?? 'KleMock!2026';
  const SETUP_SECRET = crypto.randomBytes(24).toString('hex');
  const ADMIN_EMAIL = 'sole.owner@kle-sample.edu';
  const ADMIN_PASSWORD = `SoleOwner-${crypto.randomBytes(12).toString('hex')}`;
  let tempDir: string;
  let statePath: string;

  before(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kle-first-admin-'));
    statePath = path.join(tempDir, 'main-admin-state.json');
  });

  after(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('keeps Main Admin completely disabled (404) by default across restarts even if setup secret is set', async () => {
    const defDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kle-default-disabled-'));
    const envWithSecretOnly = {
      FIRST_ADMIN_SETUP_SECRET: SETUP_SECRET,
      ADMIN_BOOTSTRAP_STATE_PATH: path.join(defDir, 'state.json'),
    };
    const srvBoot1 = await startTestServer(envWithSecretOnly);
    try {
      // Public website APIs work normally
      assert.equal((await srvBoot1.api('/api/v1/events')).status, 200);
      assert.equal((await srvBoot1.api('/api/v1/placements')).status, 200);

      // Student & Professor Sign In continue working normally
      const stuLogin = await srvBoot1.api('/api/v1/identity/login', {
        method: 'POST',
        body: { portal: 'student', email: 'student.demo@kle-sample.edu', password: SEED_PASSWORD },
      });
      assert.equal(stuLogin.status, 200);
      const profLogin = await srvBoot1.api('/api/v1/identity/login', {
        method: 'POST',
        body: { portal: 'professor', email: 'professor.demo@kle-sample.edu', password: SEED_PASSWORD },
      });
      assert.equal(profLogin.status, 200);

      // All Main Admin routes & APIs return 404 (not exposed to unauthenticated or authenticated users)
      assert.equal((await srvBoot1.api('/api/v1/identity/admin-setup-status')).status, 404);
      assert.equal(
        (
          await srvBoot1.api('/api/v1/identity/admin-setup', {
            method: 'POST',
            body: {
              setupSecret: SETUP_SECRET,
              fullName: 'Blocked Owner',
              email: ADMIN_EMAIL,
              password: ADMIN_PASSWORD,
              confirmPassword: ADMIN_PASSWORD,
            },
          })
        ).status,
        404,
      );
      assert.equal(
        (
          await srvBoot1.api('/api/v1/identity/login', {
            method: 'POST',
            body: { portal: 'admin', email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
          })
        ).status,
        404,
      );
      for (const ep of [
        '/api/v1/admin/overview',
        '/api/v1/admin/users',
        '/api/v1/admin/analytics',
        '/api/v1/admin/monitoring',
        '/api/v1/admin/error-logs',
        '/api/v1/admin/audit-logs',
        '/api/v1/admin/settings',
      ]) {
        assert.equal((await srvBoot1.api(ep)).status, 404);
        assert.equal(
          (await srvBoot1.api(ep, { token: profLogin.json.data.token })).status,
          404,
        );
      }

      // No bootstrap state file or Main Admin account created
      assert.equal(fs.existsSync(path.join(defDir, 'state.json')), false);
    } finally {
      await srvBoot1.close();
    }

    // Simulated restart still keeps Main Admin disabled by default
    const srvBoot2 = await startTestServer(envWithSecretOnly);
    try {
      assert.equal((await srvBoot2.api('/api/v1/identity/admin-setup-status')).status, 404);
      assert.equal((await srvBoot2.api('/api/v1/admin/overview')).status, 404);
    } finally {
      await srvBoot2.close();
      fs.rmSync(defDir, { recursive: true, force: true });
    }
  });

  it('fails closed when ENABLE_MAIN_ADMIN=true but FIRST_ADMIN_SETUP_SECRET is not configured in server environment', async () => {
    const unsetDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kle-unset-secret-'));
    const srv = await startTestServer({
      ENABLE_MAIN_ADMIN: 'true',
      ADMIN_BOOTSTRAP_STATE_PATH: path.join(unsetDir, 'state.json'),
    });
    try {
      const status = await srv.api('/api/v1/identity/admin-setup-status');
      assert.equal(status.status, 200);
      assert.equal(status.json.data.setupAvailable, true);
      assert.equal(status.json.data.secretConfigured, false);

      const attempt = await srv.api('/api/v1/identity/admin-setup', {
        method: 'POST',
        body: {
          setupSecret: 'anything',
          fullName: 'Owner',
          email: ADMIN_EMAIL,
          password: ADMIN_PASSWORD,
          confirmPassword: ADMIN_PASSWORD,
        },
      });
      assert.equal(attempt.status, 503);
    } finally {
      await srv.close();
      fs.rmSync(unsetDir, { recursive: true, force: true });
    }
  });

  it('starts with zero Main Admin accounts, rejects wrong secret, creates exactly one on concurrent attempts, and persists lock across restart', async () => {
    // --- Boot 1: Fresh system with configured secret ---
    const srv1 = await startTestServer({
      ENABLE_MAIN_ADMIN: 'true',
      FIRST_ADMIN_SETUP_SECRET: SETUP_SECRET,
      ADMIN_BOOTSTRAP_STATE_PATH: statePath,
    });
    try {
      // Unauthenticated public homepage API reads succeed
      const eventsPublic = await srv1.api('/api/v1/events');
      assert.equal(eventsPublic.status, 200);
      const placementsPublic = await srv1.api('/api/v1/placements');
      assert.equal(placementsPublic.status, 200);

      // Private endpoints reject unauthenticated visitors
      assert.equal((await srv1.api('/api/v1/registrations/mine')).status, 401);
      assert.equal((await srv1.api('/api/v1/admin/overview')).status, 401);

      // Confirm zero pre-seeded Main Admin account can log in
      const noDefaultAdmin = await srv1.api('/api/v1/identity/login', {
        method: 'POST',
        body: { portal: 'admin', email: 'admin.demo@kle-sample.edu', password: SEED_PASSWORD },
      });
      assert.equal(noDefaultAdmin.status, 401);

      // Wrong setup secret rejected (403)
      const wrongSecret = await srv1.api('/api/v1/identity/admin-setup', {
        method: 'POST',
        body: {
          setupSecret: 'wrong-secret-value',
          fullName: 'Intruder',
          email: 'intruder@kle-sample.edu',
          password: ADMIN_PASSWORD,
          confirmPassword: ADMIN_PASSWORD,
        },
      });
      assert.equal(wrongSecret.status, 403);

      // Concurrent authorized setup attempts -> EXACTLY ONE succeeds (201), others rejected (409)
      const concurrent = await Promise.all([
        srv1.api('/api/v1/identity/admin-setup', {
          method: 'POST',
          body: {
            setupSecret: SETUP_SECRET,
            fullName: 'Primary Owner',
            email: ADMIN_EMAIL,
            password: ADMIN_PASSWORD,
            confirmPassword: ADMIN_PASSWORD,
          },
        }),
        srv1.api('/api/v1/identity/admin-setup', {
          method: 'POST',
          body: {
            setupSecret: SETUP_SECRET,
            fullName: 'Second Racer',
            email: 'racer2@kle-sample.edu',
            password: ADMIN_PASSWORD,
            confirmPassword: ADMIN_PASSWORD,
          },
        }),
        srv1.api('/api/v1/identity/admin-setup', {
          method: 'POST',
          body: {
            setupSecret: SETUP_SECRET,
            fullName: 'Third Racer',
            email: 'racer3@kle-sample.edu',
            password: ADMIN_PASSWORD,
            confirmPassword: ADMIN_PASSWORD,
          },
        }),
      ]);

      const successes = concurrent.filter((r) => r.status === 201);
      const conflicts = concurrent.filter((r) => r.status === 409);
      assert.equal(successes.length, 1, 'Exactly one concurrent setup call must succeed');
      assert.equal(conflicts.length, 2, 'All losing concurrent setup calls must be rejected with 409');

      const ownerToken = successes[0]!.json.data.token as string;
      const ownerEmail = successes[0]!.json.data.user.email as string;

      // Verify state file persists salted hash only (never plaintext password or setup secret)
      assert.equal(fs.existsSync(statePath), true);
      const rawState = fs.readFileSync(statePath, 'utf8');
      assert.equal(rawState.includes(ADMIN_PASSWORD), false);
      assert.equal(rawState.includes(SETUP_SECRET), false);

      // Second sequential setup attempt is rejected (409)
      const second = await srv1.api('/api/v1/identity/admin-setup', {
        method: 'POST',
        body: {
          setupSecret: SETUP_SECRET,
          fullName: 'Duplicate Admin',
          email: 'dup.admin@kle-sample.edu',
          password: ADMIN_PASSWORD,
          confirmPassword: ADMIN_PASSWORD,
        },
      });
      assert.equal(second.status, 409);

      // Ordinary student signup ignores spoofed role fields
      const studentRes = await srv1.api('/api/v1/identity/students/signup', {
        method: 'POST',
        body: {
          fullName: 'Normal Student',
          registrationNumber: 'KLE2026SEC01',
          course: 'B.E. CS',
          email: 'normal.student@kle-sample.edu',
          password: 'StudentPassword!123',
          role: 'SUPER_ADMIN',
          rolePreset: 'MAIN_ADMIN',
          roles: [{ role: 'SUPER_ADMIN', collegeId: null, categoryScope: 'PLATFORM_WIDE' }],
        },
      });
      assert.equal(studentRes.status, 201);
      assert.equal(
        studentRes.json.data.user.roles.some((r: { role: string }) => r.role === 'SUPER_ADMIN'),
        false,
      );
      const studentToken = studentRes.json.data.token as string;
      const studentId = studentRes.json.data.user.userId as string;

      // Students and Professors get 403 on all Main Admin endpoints
      const profLogin = await srv1.api('/api/v1/identity/login', {
        method: 'POST',
        body: { portal: 'professor', email: 'professor.demo@kle-sample.edu', password: SEED_PASSWORD },
      });
      assert.equal(profLogin.status, 200);
      const profToken = profLogin.json.data.token as string;

      assert.equal((await srv1.api('/api/v1/admin/overview', { token: studentToken })).status, 403);
      assert.equal((await srv1.api('/api/v1/admin/overview', { token: profToken })).status, 403);
      assert.equal((await srv1.api('/api/v1/admin/error-logs', { token: profToken })).status, 403);
      assert.equal((await srv1.api('/api/v1/admin/audit-logs', { token: studentToken })).status, 403);

      // Main Admin cannot promote a second user to MAIN_ADMIN
      const promoteRes = await srv1.api(`/api/v1/admin/users/${studentId}`, {
        method: 'PATCH',
        token: ownerToken,
        body: { rolePreset: 'MAIN_ADMIN' },
      });
      assert.equal(promoteRes.status, 403);

      // Main Admin dashboard endpoints succeed, including monitoring, error logs, and audit logs
      for (const ep of [
        '/api/v1/admin/overview',
        '/api/v1/admin/users',
        '/api/v1/admin/analytics',
        '/api/v1/admin/monitoring',
        '/api/v1/admin/error-logs',
        '/api/v1/admin/audit-logs',
        '/api/v1/admin/settings',
      ]) {
        const res = await srv1.api(ep, { token: ownerToken });
        assert.equal(res.status, 200, `Expected 200 for Main Admin on ${ep}`);
      }

      const auditRes = await srv1.api('/api/v1/admin/audit-logs', { token: ownerToken });
      assert.equal(
        auditRes.json.data.logs.some(
          (l: { action: string }) => l.action === 'FIRST_MAIN_ADMIN_CREATED',
        ),
        true,
      );

      // Wrong-secret and duplicate setup attempts are logged in error logs
      const errRes = await srv1.api('/api/v1/admin/error-logs', { token: ownerToken });
      assert.equal(
        errRes.json.data.logs.some((e: { route: string }) => e.route === '/api/v1/identity/admin-setup'),
        true,
      );

      // Check created email is preserved across restart in Boot 2
      assert.ok(ownerEmail);
      await srv1.close();

      // --- Boot 2: Simulated server restart pointing at the same bootstrap state file ---
      const srv2 = await startTestServer({
        ENABLE_MAIN_ADMIN: 'true',
        FIRST_ADMIN_SETUP_SECRET: SETUP_SECRET,
        ADMIN_BOOTSTRAP_STATE_PATH: statePath,
      });
      try {
        const statusAfterRestart = await srv2.api('/api/v1/identity/admin-setup-status');
        assert.equal(statusAfterRestart.status, 200);
        assert.equal(statusAfterRestart.json.data.setupAvailable, false);

        const postRestartSetup = await srv2.api('/api/v1/identity/admin-setup', {
          method: 'POST',
          body: {
            setupSecret: SETUP_SECRET,
            fullName: 'After Restart Attacker',
            email: 'after.restart@kle-sample.edu',
            password: ADMIN_PASSWORD,
            confirmPassword: ADMIN_PASSWORD,
          },
        });
        assert.equal(postRestartSetup.status, 409);

        // Claimed Main Admin can still sign in after restart with their password
        const loginAfterRestart = await srv2.api('/api/v1/identity/login', {
          method: 'POST',
          body: { portal: 'admin', email: ownerEmail, password: ADMIN_PASSWORD },
        });
        assert.equal(loginAfterRestart.status, 200);

        // And is still blocked from public Professor Sign In
        const blockedOnProfPortal = await srv2.api('/api/v1/identity/login', {
          method: 'POST',
          body: { portal: 'professor', email: ownerEmail, password: ADMIN_PASSWORD },
        });
        assert.equal(blockedOnProfPortal.status, 403);
      } finally {
        await srv2.close();
      }
    } catch (err) {
      await srv1.close();
      throw err;
    }
  });

  it('contains no Main Admin links, buttons, or options in public navigation or sign-in pages', () => {
    const publicFiles = [
      'src/pages/home/HomePage.tsx',
      'src/shared/ui/Header.tsx',
      'src/shared/ui/Footer.tsx',
      'src/pages/auth/LoginPage.tsx',
      'src/pages/auth/StudentLoginPage.tsx',
      'src/pages/about/AboutPage.tsx',
    ];
    for (const file of publicFiles) {
      const src = fs.readFileSync(file, 'utf8');
      assert.equal(src.includes('/admin-access'), false, `${file} must not link to /admin-access`);
      assert.equal(src.includes("'/admin'"), false, `${file} must not link to /admin`);
      assert.equal(src.includes('RolePreviewDropdown'), false, `${file} must not use RolePreviewDropdown`);
      assert.equal(/Main Admin/.test(src), false, `${file} must not display Main Admin option`);
    }

    const adminAccessSrc = fs.readFileSync('src/pages/auth/AdminAccessPage.tsx', 'utf8');
    assert.equal(adminAccessSrc.includes('KleMock!2026'), false, 'AdminAccessPage must not expose hardcoded password');
    assert.equal(adminAccessSrc.includes('admin.demo@kle-sample.edu'), false, 'AdminAccessPage must not expose demo admin email');
  });
});
