import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createApiApp } from '../../server.ts';
import { loadConfig } from '../../server/shared/config.ts';
import { Logger } from '../../server/shared/logger.ts';
import { AccountStatus, UserRole } from '../../server/shared/types.ts';

let server: http.Server;
let baseUrl: string;

async function postJson(path: string, body: unknown, token?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  return { status: res.status, json: (await res.json()) as Record<string, unknown> };
}

async function getJson(path: string, token?: string) {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, { headers });
  return { status: res.status, json: (await res.json()) as Record<string, unknown> };
}

before(async () => {
  const { app } = createApiApp({
    config: loadConfig({ NODE_ENV: 'test', DATA_SOURCE_MODE: 'mock', LOG_LEVEL: 'error' }),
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
});

describe('ST-AUTH3: Stage 3 Welcome, Signup, Professor Request, Approval & RBAC Flow Tests', () => {
  it('enforces strictly two sign-in options on IntroPage and LoginPage and no localStorage tokens', () => {
    const intro = fs.readFileSync('src/pages/intro/IntroPage.tsx', 'utf8');
    const login = fs.readFileSync('src/pages/auth/LoginPage.tsx', 'utf8');
    const authCtx = fs.readFileSync('src/modules/identity/AuthContext.tsx', 'utf8');

    assert.match(intro, /Student Sign In/);
    assert.match(intro, /Professor Sign In/);
    assert.equal(/Admin Sign In/i.test(intro), false);
    assert.equal(/Guest Sign In/i.test(intro), false);
    assert.equal(/Admin Sign In/i.test(login), false);
    assert.equal(/\blocalStorage\s*\./.test(authCtx), false);
    assert.equal(/\bsessionStorage\s*\./.test(authCtx), false);
  });

  it('registers students directly with hardcoded STUDENT role (ignores privilege escalation)', async () => {
    const signup = await postJson('/api/v1/identity/students/signup', {
      fullName: 'Asha Test Student',
      collegeId: 'sample-college-a',
      course: 'B.E. Computer Science',
      email: 'asha.new@kle-sample.edu',
      phone: '9876543210',
      password: 'SafePassword!1',
      // Attempted privilege escalation must be ignored by server
      role: 'SUPER_ADMIN',
      isBranchPrincipal: true,
    });
    assert.equal(signup.status, 201);
    const data = signup.json.data as {
      token: string;
      user: { accountStatus: string; roles: Array<{ role: string; isBranchPrincipal?: boolean }> };
    };
    assert.equal(data.user.accountStatus, AccountStatus.ACTIVE);
    assert.equal(data.user.roles.length, 1);
    assert.equal(data.user.roles[0]!.role, UserRole.STUDENT);
    assert.equal(Boolean(data.user.roles[0]!.isBranchPrincipal), false);

    // Duplicate email rejected
    const dup = await postJson('/api/v1/identity/students/signup', {
      fullName: 'Asha Duplicate',
      collegeId: 'sample-college-a',
      course: 'B.E. CS',
      email: 'asha.new@kle-sample.edu',
      phone: '9876543211',
      password: 'SafePassword!1',
    });
    assert.equal(dup.status, 409);

    // Student cannot access professor workspace or request reviews
    const profProbe = await getJson('/api/v1/identity/professor-workspace-access', data.token);
    assert.equal(profProbe.status, 403);
    const revProbe = await getJson('/api/v1/identity/professor-requests', data.token);
    assert.equal(revProbe.status, 403);

    // Student cannot sign in via professor portal
    const wrongPortal = await postJson('/api/v1/identity/login', {
      portal: 'professor',
      email: 'asha.new@kle-sample.edu',
      password: 'SafePassword!1',
    });
    assert.equal(wrongPortal.status, 403);

    // Logout invalidates Bearer token
    await postJson('/api/v1/identity/logout', {}, data.token);
    const afterLogout = await getJson('/api/v1/identity/me', data.token);
    assert.equal(afterLogout.status, 401);
  });

  it('rejects invalid signup input with 400 validation details', async () => {
    const res = await postJson('/api/v1/identity/students/signup', {
      fullName: '',
      collegeId: 'bad/../id',
      course: '',
      email: 'not-an-email',
      phone: 'abc',
      password: '123',
    });
    assert.equal(res.status, 400);
    const error = res.json.error as { code: string; details: Record<string, string> };
    assert.equal(error.code, 'VALIDATION_ERROR');
    assert.ok(error.details.fullName);
    assert.ok(error.details.email);
    assert.ok(error.details.password);
  });

  it('blocks pending professor login and enforces branch-scoped Principal & Main Admin review rule', async () => {
    // 1. Submit new professor access request for Branch A
    const reqRes = await postJson('/api/v1/identity/professors/request-access', {
      fullName: 'Dr. Test Applicant A',
      collegeId: 'sample-college-a',
      department: 'Computer Science',
      designation: 'Assistant Professor',
      email: 'new.prof.a@kle-sample.edu',
      phone: '9123456780',
      password: 'ProfPassword!1',
      justification: 'Teaching CS courses at Branch A.',
    });
    assert.equal(reqRes.status, 201);
    const reqData = reqRes.json.data as { requestId: string; status: string };
    assert.equal(reqData.status, AccountStatus.PENDING);

    // 2. Pending applicant MUST NOT be able to sign in
    const pendingLogin = await postJson('/api/v1/identity/login', {
      portal: 'professor',
      email: 'new.prof.a@kle-sample.edu',
      password: 'ProfPassword!1',
    });
    assert.equal(pendingLogin.status, 403);

    // 3. Branch B Principal logs in and tries to approve Branch A request -> MUST BE BLOCKED (403)
    const principalBLogin = await postJson('/api/v1/identity/login', {
      portal: 'professor',
      email: 'principal.b@kle-sample.edu',
      password: process.env.MOCK_SEED_PASSWORD ?? 'KleMock!2026',
    });
    assert.equal(principalBLogin.status, 200);
    const principalBToken = (principalBLogin.json.data as { token: string }).token;

    const listB = await getJson('/api/v1/identity/professor-requests', principalBToken);
    assert.equal(listB.status, 200);
    const itemsB = (listB.json.data as { requests: Array<{ collegeId: string }> }).requests;
    assert.equal(itemsB.every((r) => r.collegeId === 'sample-college-b'), true);

    const crossBranchAttempt = await postJson(
      `/api/v1/identity/professor-requests/${reqData.requestId}/review`,
      { decision: 'APPROVE', reviewNote: 'Should be denied' },
      principalBToken,
    );
    assert.equal(crossBranchAttempt.status, 403);

    // 4. Branch A Principal approves Branch A applicant -> records reviewer & time
    const principalALogin = await postJson('/api/v1/identity/login', {
      portal: 'professor',
      email: 'principal.a@kle-sample.edu',
      password: process.env.MOCK_SEED_PASSWORD ?? 'KleMock!2026',
    });
    assert.equal(principalALogin.status, 200);
    const principalAToken = (principalALogin.json.data as { token: string }).token;

    const approveRes = await postJson(
      `/api/v1/identity/professor-requests/${reqData.requestId}/review`,
      { decision: 'APPROVE', reviewNote: 'Verified faculty ID' },
      principalAToken,
    );
    assert.equal(approveRes.status, 200);
    const approvedReq = (
      approveRes.json.data as {
        request: { status: string; reviewedByName: string; reviewedAt: string; reviewNote: string };
      }
    ).request;
    assert.equal(approvedReq.status, AccountStatus.ACTIVE);
    assert.equal(approvedReq.reviewedByName, 'Sample Principal (Branch A)');
    assert.ok(approvedReq.reviewedAt.length > 0);
    assert.equal(approvedReq.reviewNote, 'Verified faculty ID');

    // Duplicate review returns 409 CONFLICT
    const duplicateReview = await postJson(
      `/api/v1/identity/professor-requests/${reqData.requestId}/review`,
      { decision: 'REJECT' },
      principalAToken,
    );
    assert.equal(duplicateReview.status, 409);

    // 5. Newly approved professor can NOW sign in and pass backend professor workspace guard
    const approvedLogin = await postJson('/api/v1/identity/login', {
      portal: 'professor',
      email: 'new.prof.a@kle-sample.edu',
      password: 'ProfPassword!1',
    });
    assert.equal(approvedLogin.status, 200);
    const approvedToken = (approvedLogin.json.data as { token: string }).token;
    const workspaceCheck = await getJson(
      '/api/v1/identity/professor-workspace-access',
      approvedToken,
    );
    assert.equal(workspaceCheck.status, 200);

    // 6. Main Admin can reject Branch B applicant and rejected user stays blocked
    const adminLogin = await postJson('/api/v1/identity/login', {
      portal: 'professor',
      email: 'admin.demo@kle-sample.edu',
      password: process.env.MOCK_SEED_PASSWORD ?? 'KleMock!2026',
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = (adminLogin.json.data as { token: string }).token;

    const rejectRes = await postJson(
      '/api/v1/identity/professor-requests/req-sample-branch-b/review',
      { decision: 'REJECT', reviewNote: 'Could not verify department record' },
      adminToken,
    );
    assert.equal(rejectRes.status, 200);
    const rejectedReq = (
      rejectRes.json.data as { request: { status: string; reviewedByName: string } }
    ).request;
    assert.equal(rejectedReq.status, AccountStatus.REJECTED);
    assert.equal(rejectedReq.reviewedByName, 'Sample Main Admin');

    const rejectedLogin = await postJson('/api/v1/identity/login', {
      portal: 'professor',
      email: 'pending.prof.b@kle-sample.edu',
      password: process.env.MOCK_SEED_PASSWORD ?? 'KleMock!2026',
    });
    assert.equal(rejectedLogin.status, 403);
  });
});
