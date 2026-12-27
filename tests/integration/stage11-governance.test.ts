import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createApiApp } from '../../server.ts';
import { loadConfig } from '../../server/shared/config.ts';
import { Logger } from '../../server/shared/logger.ts';

let server: http.Server;
let baseUrl: string;

async function login(portal: 'student' | 'professor', email: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/v1/identity/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      portal,
      email,
      password: process.env.MOCK_SEED_PASSWORD ?? 'KleMock!2026',
    }),
  });
  assert.equal(res.status, 200, `Login failed for ${email}`);
  const body = (await res.json()) as { data: { token: string } };
  return body.data.token;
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

describe('ST-GOV11: Stage 11 Separate Principal, Main Admin & Placement Officer Dashboards', () => {
  let studentToken: string;
  let teacherToken: string;
  let officerAToken: string;
  let principalAToken: string;
  let adminToken: string;

  it('requires authentication and ignores email-based spoofing headers', async () => {
    for (const path of [
      '/api/v1/admin/overview',
      '/api/v1/admin/branches',
      '/api/v1/admin/users',
      '/api/v1/admin/audit-logs',
      '/api/v1/principal-dashboard',
    ]) {
      const res = await fetch(`${baseUrl}${path}`, {
        headers: { 'X-User-Email': 'admin.demo@kle-sample.edu' },
      });
      assert.equal(res.status, 401, `Expected 401 for spoofed unauth request to ${path}`);
    }

    studentToken = await login('student', 'student.demo@kle-sample.edu');
    teacherToken = await login('professor', 'professor.demo@kle-sample.edu');
    officerAToken = await login('professor', 'placement.officer@kle-sample.edu');
    principalAToken = await login('professor', 'principal.a@kle-sample.edu');
    adminToken = await login('professor', 'admin.demo@kle-sample.edu');

    // Supplying Main Admin email in header or body as a student still returns 403
    const spoofAdminRes = await fetch(`${baseUrl}/api/v1/admin/overview`, {
      headers: {
        Authorization: `Bearer ${studentToken}`,
        'X-User-Email': 'admin.demo@kle-sample.edu',
        'X-Role': 'SUPER_ADMIN',
      },
    });
    assert.equal(spoofAdminRes.status, 403);
  });

  it('enforces the documented role-permission matrix across every role', async () => {
    const check = async (
      label: string,
      token: string,
      path: string,
      expectedStatus: number,
    ) => {
      const res = await fetch(`${baseUrl}${path}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, expectedStatus, `${label} -> ${path} expected ${expectedStatus}, got ${res.status}`);
      return res;
    };

    // STUDENT — zero management access
    await check('Student', studentToken, '/api/v1/admin/overview', 403);
    await check('Student', studentToken, '/api/v1/principal-dashboard', 403);
    await check('Student', studentToken, '/api/v1/principal/event-submissions', 403);
    await check('Student', studentToken, '/api/v1/placements/manage/overview', 403);
    await check('Student', studentToken, '/api/v1/identity/professor-requests', 403);

    // TEACHER / STAFF — strictly assigned permissions only
    await check('Teacher', teacherToken, '/api/v1/admin/overview', 403);
    await check('Teacher', teacherToken, '/api/v1/admin/branches', 403);
    await check('Teacher', teacherToken, '/api/v1/admin/users', 403);
    await check('Teacher', teacherToken, '/api/v1/principal-dashboard', 403);
    await check('Teacher', teacherToken, '/api/v1/principal/event-submissions', 403);
    await check('Teacher', teacherToken, '/api/v1/placements/manage/overview', 403);
    await check('Teacher', teacherToken, '/api/v1/identity/professor-requests', 403);

    // PLACEMENT OFFICER — placement management only
    await check('Placement Officer', officerAToken, '/api/v1/placements/manage/overview', 200);
    await check('Placement Officer', officerAToken, '/api/v1/admin/overview', 403);
    await check('Placement Officer', officerAToken, '/api/v1/principal-dashboard', 403);
    await check('Placement Officer', officerAToken, '/api/v1/principal/event-submissions', 403);
    await check('Placement Officer', officerAToken, '/api/v1/identity/professor-requests', 403);

    // BRANCH A PRINCIPAL — own branch only, blocked from Main Admin & Placements
    const pDashRes = await check('Principal A', principalAToken, '/api/v1/principal-dashboard', 200);
    const pDashBody = (await pDashRes.json()) as {
      data: { branchCollegeId: string; permissions: { canManageBranches: boolean; canManageAllUsers: boolean } };
    };
    assert.equal(pDashBody.data.branchCollegeId, 'sample-college-a');
    assert.equal(pDashBody.data.permissions.canManageBranches, false);
    assert.equal(pDashBody.data.permissions.canManageAllUsers, false);

    await check('Principal A', principalAToken, '/api/v1/principal/event-submissions', 200);
    await check('Principal A', principalAToken, '/api/v1/admin/overview', 403);
    await check('Principal A', principalAToken, '/api/v1/admin/branches', 403);
    await check('Principal A', principalAToken, '/api/v1/admin/users', 403);
    await check('Principal A', principalAToken, '/api/v1/admin/audit-logs', 403);
    await check('Principal A', principalAToken, '/api/v1/placements/manage/overview', 403);

    // Principal A cannot review Branch B's pending professor request
    const crossReqRes = await fetch(
      `${baseUrl}/api/v1/identity/professor-requests/req-sample-branch-b/review`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${principalAToken}` },
        body: JSON.stringify({ decision: 'APPROVE' }),
      },
    );
    assert.equal(crossReqRes.status, 403);

    // MAIN ADMIN — platform-wide governance, cross-branch requests, BLOCKED from Principal event approvals
    const adminOvRes = await check('Main Admin', adminToken, '/api/v1/admin/overview', 200);
    const adminOvBody = (await adminOvRes.json()) as { data: { roleMatrix: Array<{ roleKey: string }> } };
    assert.ok(adminOvBody.data.roleMatrix.length >= 5);

    const adminReqRes = await check('Main Admin', adminToken, '/api/v1/identity/professor-requests', 200);
    const adminReqBody = (await adminReqRes.json()) as {
      data: { reviewerScope: string; requests: Array<{ collegeId: string }> };
    };
    assert.equal(adminReqBody.data.reviewerScope, 'ALL_BRANCHES');
    assert.ok(adminReqBody.data.requests.some((r) => r.collegeId === 'sample-college-a'));
    assert.ok(adminReqBody.data.requests.some((r) => r.collegeId === 'sample-college-b'));

    await check('Main Admin', adminToken, '/api/v1/principal-dashboard', 403);
    await check('Main Admin', adminToken, '/api/v1/principal/event-submissions', 403);
  });

  it('supports Main Admin branch management, user role updates, session revocation & audit logging', async () => {
    // 1. Create & update a branch
    const createBrRes = await fetch(`${baseUrl}/api/v1/admin/branches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        collegeId: 'sample-college-c',
        officialName: 'KLE Sample Institute (Branch C)',
        shortName: 'KLE Branch C',
        branchCode: 'KLE-BR-C',
        city: 'Hubballi',
        state: 'Karnataka',
      }),
    });
    assert.equal(createBrRes.status, 201);

    // Duplicate branch ID -> 409
    const dupBrRes = await fetch(`${baseUrl}/api/v1/admin/branches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        collegeId: 'sample-college-c',
        officialName: 'Duplicate Branch C',
        shortName: 'Dup C',
        branchCode: 'KLE-DUP',
        city: 'Hubballi',
        state: 'Karnataka',
      }),
    });
    assert.equal(dupBrRes.status, 409);

    const patchBrRes = await fetch(`${baseUrl}/api/v1/admin/branches/sample-college-c`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ isActive: false }),
    });
    assert.equal(patchBrRes.status, 200);

    // 2. List users — passwordHash must NEVER be returned
    const usersRes = await fetch(`${baseUrl}/api/v1/admin/users`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(usersRes.status, 200);
    const usersBody = (await usersRes.json()) as {
      data: { users: Array<Record<string, unknown>> };
    };
    assert.ok(usersBody.data.users.length > 0);
    for (const u of usersBody.data.users) {
      assert.equal('passwordHash' in u, false, 'passwordHash must NEVER be exposed');
      assert.equal('password' in u, false, 'password must NEVER be exposed');
    }

    // 3. Self-lockout safeguard for Main Admin
    const selfLockRes = await fetch(`${baseUrl}/api/v1/admin/users/mock-main-admin`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ accountStatus: 'REJECTED' }),
    });
    assert.equal(selfLockRes.status, 400);

    // 4. Merging SUPER_ADMIN + isBranchPrincipal is blocked
    const mergeRoleRes = await fetch(`${baseUrl}/api/v1/admin/users/mock-prof-approved`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        roles: [
          {
            role: 'SUPER_ADMIN',
            collegeId: 'sample-college-a',
            categoryScope: 'PLATFORM_WIDE',
            isBranchPrincipal: true,
          },
        ],
      }),
    });
    assert.equal(mergeRoleRes.status, 400);

    // 5. Updating a user's access immediately revokes their active session token
    const tempStudentRes = await fetch(`${baseUrl}/api/v1/identity/students/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Stage 11 Access Test User',
        collegeId: 'sample-college-a',
        course: 'B.E. CS',
        email: 's11.revoke@kle-sample.edu',
        phone: '+91 9000011122',
        password: process.env.MOCK_SEED_PASSWORD ?? 'KleMock!2026',
      }),
    });
    assert.equal(tempStudentRes.status, 201);
    const tempStudentBody = (await tempStudentRes.json()) as {
      data: { token: string; user: { userId: string } };
    };

    // Token works before admin update
    const beforeMe = await fetch(`${baseUrl}/api/v1/identity/me`, {
      headers: { Authorization: `Bearer ${tempStudentBody.data.token}` },
    });
    assert.equal(beforeMe.status, 200);

    // Main Admin updates status -> REJECTED (sessions revoked immediately)
    const revokeRes = await fetch(
      `${baseUrl}/api/v1/admin/users/${tempStudentBody.data.user.userId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ accountStatus: 'REJECTED' }),
      },
    );
    assert.equal(revokeRes.status, 200);
    const revokeBody = (await revokeRes.json()) as { data: { sessionsRevoked: boolean } };
    assert.equal(revokeBody.data.sessionsRevoked, true);

    // Old token must now fail with 401
    const afterMe = await fetch(`${baseUrl}/api/v1/identity/me`, {
      headers: { Authorization: `Bearer ${tempStudentBody.data.token}` },
    });
    assert.equal(afterMe.status, 401);

    // 6. Audit logs record sensitive admin actions
    const auditRes = await fetch(`${baseUrl}/api/v1/admin/audit-logs?limit=50`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(auditRes.status, 200);
    const auditBody = (await auditRes.json()) as { data: { logs: Array<{ action: string }> } };
    const actions = new Set(auditBody.data.logs.map((l) => l.action));
    assert.ok(actions.has('CREATE_BRANCH'));
    assert.ok(actions.has('UPDATE_BRANCH'));
    assert.ok(actions.has('UPDATE_USER_ACCESS'));
  });

  it('satisfies Stage 11 separate dashboard UI contracts and design-system rules', () => {
    const adminSrc = fs.readFileSync('src/pages/admin-dashboard/AdminDashboardPage.tsx', 'utf8');
    const principalSrc = fs.readFileSync('src/pages/principal/PrincipalDashboardPage.tsx', 'utf8');
    const officerSrc = fs.readFileSync(
      'src/pages/placements/PlacementOfficerManagePage.tsx',
      'utf8',
    );
    const loginSrc = fs.readFileSync('src/pages/auth/ProfessorLoginPage.tsx', 'utf8');

    for (const [name, src] of [
      ['AdminDashboardPage', adminSrc],
      ['PrincipalDashboardPage', principalSrc],
      ['PlacementOfficerManagePage', officerSrc],
    ] as const) {
      assert.equal(src.includes('border-l-4'), false, `${name} must not use border-l-4`);
    }

    assert.match(adminSrc, /Main Admin Dashboard/);
    assert.match(adminSrc, /Documented role-permission matrix/);
    assert.match(adminSrc, /Branches/);
    assert.match(adminSrc, /Users &amp; Roles/);
    assert.match(adminSrc, /Professor Requests/);
    assert.match(adminSrc, /Audit Log/);

    assert.match(principalSrc, /Principal Dashboard/);
    assert.match(principalSrc, /Own-Branch Event Approvals/);
    assert.match(principalSrc, /Professor access requests/);

    assert.match(officerSrc, /Placement Officer Dashboard/);

    assert.match(loginSrc, /\/admin/);
    assert.match(loginSrc, /\/dashboard\/principal/);
    assert.match(loginSrc, /\/dashboard\/placement-officer/);
    assert.match(loginSrc, /\/representative/);
  });
});
