import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createApiApp } from '../../server.ts';
import { hasCategoryAndCollegeScope } from '../../server/shared/auth.ts';
import { loadConfig } from '../../server/shared/config.ts';
import { Logger } from '../../server/shared/logger.ts';
import { resolveSafePath } from '../../server/shared/security.ts';
import {
  AccountStatus,
  CategoryScope,
  UserRole,
  type AuthenticatedPrincipal,
} from '../../server/shared/types.ts';

let server: http.Server;
let baseUrl: string;

const STUDENT_PRINCIPAL: AuthenticatedPrincipal = {
  userId: 'sec-student',
  email: 'sec-student@kle-sample.edu',
  collegeId: 'sample-college-a',
  displayName: 'Security Test Student',
  accountStatus: AccountStatus.ACTIVE,
  roles: [
    {
      role: UserRole.STUDENT,
      collegeId: 'sample-college-a',
      categoryScope: CategoryScope.PLATFORM_WIDE,
    },
  ],
  isSimulated: true,
};

const CLUB_REP_PRINCIPAL: AuthenticatedPrincipal = {
  userId: 'sec-club-rep',
  email: 'sec-club-rep@kle-sample.edu',
  collegeId: 'sample-college-a',
  displayName: 'Security Test Club Rep',
  accountStatus: AccountStatus.ACTIVE,
  roles: [
    {
      role: UserRole.CLUB_REPRESENTATIVE,
      collegeId: 'sample-college-a',
      categoryScope: CategoryScope.TECHNICAL,
    },
  ],
  isSimulated: true,
};

before(async () => {
  const { app } = createApiApp({
    config: loadConfig({
      NODE_ENV: 'production',
      DATA_SOURCE_MODE: 'mock',
      LOG_LEVEL: 'error',
      CORS_ALLOWED_ORIGINS: 'https://trusted.kle.example',
    }),
    logger: new Logger('error', () => {}),
    sessionResolver: {
      resolve(req) {
        const token = req.header('authorization');
        if (token === 'Bearer student-test-token') {
          return STUDENT_PRINCIPAL;
        }
        if (token === 'Bearer club-rep-test-token') {
          return CLUB_REP_PRINCIPAL;
        }
        // Roll-number header MUST NEVER grant authentication.
        return null;
      },
    },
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
});

describe('ST-SEC: OWASP ASVS 5.0.0 Security & RBAC Foundation Tests', () => {
  it('sets required security headers and omits X-Frame-Options for iframe preview compatibility', async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.equal(res.headers.get('x-powered-by'), null);
    assert.equal(res.headers.get('x-frame-options'), null);
  });

  it('rejects unauthenticated access and roll-number spoofing attempts with 401', async () => {
    const res = await fetch(`${baseUrl}/api/v1/technical-events`, {
      headers: { 'X-Roll-Number': '01FE22BCS999' },
    });
    assert.equal(res.status, 401);
  });

  it('blocks Student role from admin, roster, audit, email, and submissions endpoints with 403', async () => {
    const restrictedPrefixes = [
      '/api/v1/student-roster',
      '/api/v1/audit',
      '/api/v1/email',
      '/api/v1/submissions-review',
      '/api/v1/ai-extraction',
    ];
    for (const route of restrictedPrefixes) {
      const res = await fetch(`${baseUrl}${route}`, {
        headers: { Authorization: 'Bearer student-test-token' },
      });
      assert.equal(res.status, 403, `Expected 403 for Student on ${route}`);
    }
  });

  it('enforces college and category scope for representatives', () => {
    assert.equal(
      hasCategoryAndCollegeScope(CLUB_REP_PRINCIPAL, CategoryScope.TECHNICAL, 'sample-college-a'),
      true,
    );
    assert.equal(
      hasCategoryAndCollegeScope(CLUB_REP_PRINCIPAL, CategoryScope.CULTURAL, 'sample-college-a'),
      false,
    );
    assert.equal(
      hasCategoryAndCollegeScope(CLUB_REP_PRINCIPAL, CategoryScope.TECHNICAL, 'sample-college-b'),
      false,
    );
  });

  it('does not emit wildcard CORS for untrusted origins', async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { Origin: 'https://untrusted.example' },
    });
    assert.equal(res.headers.get('access-control-allow-origin'), null);

    const allowed = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { Origin: 'https://trusted.kle.example' },
    });
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://trusted.kle.example');
  });

  it('prevents path traversal outside the intended base directory', () => {
    const base = path.resolve('public/assets');
    assert.equal(resolveSafePath(base, '../../etc/passwd'), null);
    assert.equal(resolveSafePath(base, '../secrets.env'), null);
    assert.ok(resolveSafePath(base, 'aistudio/README_806126e1.md'));
  });

  it('ensures no secret/service-role keys appear in frontend source files', () => {
    const configContent = fs.readFileSync('src/shared/config/index.ts', 'utf8');
    assert.equal(configContent.includes('SERVICE_ROLE'), false);
    assert.equal(configContent.includes('GEMINI_API_KEY'), false);
    assert.equal(configContent.includes('EMAIL_PROVIDER_API_KEY'), false);
  });

  it('returns 400 for malformed JSON and 413 for oversized bodies without leaking stack traces', async () => {
    const badJson = await fetch(`${baseUrl}/api/v1/identity/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid json',
    });
    assert.equal(badJson.status, 400);
    const badBody = (await badJson.json()) as { success: boolean; error: { code: string } };
    assert.equal(badBody.success, false);
    assert.equal(badBody.error.code, 'INVALID_JSON');

    const oversized = await fetch(`${baseUrl}/api/v1/identity/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'a@b.co', password: 'x'.repeat(2_000_000) }),
    });
    assert.equal(oversized.status, 413);
    const overBody = (await oversized.json()) as { success: boolean; error: { code: string } };
    assert.equal(overBody.success, false);
    assert.equal(overBody.error.code, 'PAYLOAD_TOO_LARGE');

    const health = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(health.status, 200);
  });
});
