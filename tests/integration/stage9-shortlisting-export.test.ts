import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import ExcelJS from 'exceljs';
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

async function signupStudent(
  email: string,
  fullName: string,
  collegeId: 'sample-college-a' | 'sample-college-b',
): Promise<string> {
  const res = await fetch(`${baseUrl}/api/v1/identity/students/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName,
      collegeId,
      course: 'B.E. Computer Science',
      email,
      phone: '+91 9000012345',
      password: process.env.MOCK_SEED_PASSWORD ?? 'KleMock!2026',
    }),
  });
  assert.equal(res.status, 201, `Signup failed for ${email}`);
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

describe('IT-SRT9: Stage 9 Home-College Shortlisting, Final List Submission & XLSX/PDF Export', () => {
  let profAToken: string;
  let principalBToken: string;
  let adminToken: string;
  let stuA1Token: string;
  let stuA2Token: string;
  let stuA3Token: string;
  let stuA4Token: string;
  let stuB1Token: string;

  let regA1SelectedId: string;
  let regA2TeamSelectedId: string;
  let regA3RejectedId: string;
  let regA4PendingId: string;
  let regB1Id: string;

  it('routes cross-branch registrations strictly to each student home college and restricts review access', async () => {
    profAToken = await login('professor', 'professor.demo@kle-sample.edu');
    principalBToken = await login('professor', 'principal.b@kle-sample.edu');
    adminToken = await login('professor', 'admin.demo@kle-sample.edu');

    // Students from Branch A register for Branch B's cultural event (sample-cult-001)
    stuA1Token = await signupStudent('a1.s9@kle-sample.edu', '=SUM(1+1) Selected A1', 'sample-college-a');
    stuA2Token = await signupStudent('a2.s9@kle-sample.edu', 'Team Leader A2', 'sample-college-a');
    stuA3Token = await signupStudent('a3.s9@kle-sample.edu', 'Rejected Student A3', 'sample-college-a');
    stuA4Token = await signupStudent('a4.s9@kle-sample.edu', 'Pending Student A4', 'sample-college-a');
    stuB1Token = await signupStudent('b1.s9@kle-sample.edu', 'Branch B Student B1', 'sample-college-b');

    const registerIndividual = async (token: string, fullName: string, regNo: string) => {
      const res = await fetch(`${baseUrl}/api/v1/registrations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          eventId: 'sample-cult-001',
          registrationType: 'INDIVIDUAL',
          fullName,
          phoneNumber: '+91 9876500001',
          registerNumber: regNo,
          semester: 5,
        }),
      });
      assert.equal(res.status, 201);
      const body = (await res.json()) as {
        data: { registration: { registrationId: string; homeCollegeId: string; status: string } };
      };
      assert.equal(body.data.registration.status, 'PENDING');
      return body.data.registration;
    };

    const r1 = await registerIndividual(stuA1Token, '=SUM(1+1) Selected A1', '01FE22BCS101');
    assert.equal(r1.homeCollegeId, 'sample-college-a');
    regA1SelectedId = r1.registrationId;

    const r3 = await registerIndividual(stuA3Token, 'Rejected Student A3', '01FE22BCS103');
    regA3RejectedId = r3.registrationId;

    const r4 = await registerIndividual(stuA4Token, 'Pending Student A4', '01FE22BCS104');
    regA4PendingId = r4.registrationId;

    const rb1 = await registerIndividual(stuB1Token, 'Branch B Student B1', '02FE22BCS201');
    assert.equal(rb1.homeCollegeId, 'sample-college-b');
    regB1Id = rb1.registrationId;

    // Team registration from Branch A for Branch B's cultural event
    const teamRes = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${stuA2Token}`,
      },
      body: JSON.stringify({
        eventId: 'sample-cult-001',
        registrationType: 'TEAM',
        teamName: 'Stage 9 Mavericks',
        leaderName: 'Team Leader A2',
        leaderPhone: '+91 9876500002',
        leaderRegisterNumber: '01FE22BCS102',
        leaderSemester: 6,
        members: [
          { fullName: 'Maverick Member One', registerNumber: '01FE22BCS112', semester: '6' },
          { fullName: 'Maverick Member Two', registerNumber: '01FE22BCS113', semester: '5' },
        ],
      }),
    });
    assert.equal(teamRes.status, 201);
    regA2TeamSelectedId = (
      (await teamRes.json()) as { data: { registration: { registrationId: string } } }
    ).data.registration.registrationId;

    // Students and Main Admin cannot access home-review or organising queues (403)
    assert.equal(
      (await fetch(`${baseUrl}/api/v1/registrations/home-review`, {
        headers: { Authorization: `Bearer ${stuA1Token}` },
      })).status,
      403,
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/v1/registrations/home-review`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      })).status,
      403,
    );

    // Branch A professor sees ONLY Branch A registrations (4), never Branch B's (regB1Id)
    const homeARes = await fetch(`${baseUrl}/api/v1/registrations/home-review`, {
      headers: { Authorization: `Bearer ${profAToken}` },
    });
    assert.equal(homeARes.status, 200);
    const homeABody = (await homeARes.json()) as {
      data: { eventGroups: Array<{ eventId: string; registrations: Array<{ registrationId: string }> }> };
    };
    const cultGroupA = homeABody.data.eventGroups.find((g) => g.eventId === 'sample-cult-001');
    assert.ok(cultGroupA);
    assert.equal(cultGroupA.registrations.length, 4);
    assert.equal(
      cultGroupA.registrations.some((r) => r.registrationId === regB1Id),
      false,
    );

    // Organising college (Branch B) CANNOT shortlist Branch A student's registration (403)
    const crossBranchDecision = await fetch(
      `${baseUrl}/api/v1/registrations/${regA1SelectedId}/status`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${principalBToken}`,
        },
        body: JSON.stringify({ status: 'SELECTED' }),
      },
    );
    assert.equal(crossBranchDecision.status, 403);
  });

  it('forbids editing or deleting student-submitted registration details and blocks per-member team decisions', async () => {
    for (const method of ['PUT', 'PATCH', 'DELETE']) {
      const res = await fetch(`${baseUrl}/api/v1/registrations/${regA1SelectedId}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${profAToken}`,
        },
        body: method === 'DELETE' ? undefined : JSON.stringify({ fullName: 'Tampered Name' }),
      });
      assert.equal(res.status, 403, `Expected 403 on ${method}`);
    }

    // Attempt per-member decision on team -> rejected with 400
    const perMemberRes = await fetch(
      `${baseUrl}/api/v1/registrations/${regA2TeamSelectedId}/status`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${profAToken}`,
        },
        body: JSON.stringify({ status: 'SELECTED', memberIndex: 0 }),
      },
    );
    assert.equal(perMemberRes.status, 400);
  });

  it('withholds all lists from organising college until explicit Submit Final List, then sends ONLY Selected entries', async () => {
    // Before Submit Final List: organising college (Branch B) sees zero submitted lists and cannot export
    const orgBeforeRes = await fetch(
      `${baseUrl}/api/v1/registrations/organising/events/sample-cult-001/final-list`,
      { headers: { Authorization: `Bearer ${principalBToken}` } },
    );
    assert.equal(orgBeforeRes.status, 200);
    const orgBeforeBody = (await orgBeforeRes.json()) as {
      data: { hasSubmittedFinalList: boolean; selectedEntries: unknown[] };
    };
    assert.equal(orgBeforeBody.data.hasSubmittedFinalList, false);
    assert.equal(orgBeforeBody.data.selectedEntries.length, 0);

    const earlyExport = await fetch(
      `${baseUrl}/api/v1/registrations/organising/events/sample-cult-001/export?format=xlsx`,
      { headers: { Authorization: `Bearer ${principalBToken}` } },
    );
    assert.equal(earlyExport.status, 409);

    // Submitting final list with 0 selected entries fails with 400
    const zeroSubmit = await fetch(
      `${baseUrl}/api/v1/registrations/home-review/events/sample-cult-001/submit-final-list`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${profAToken}` },
      },
    );
    assert.equal(zeroSubmit.status, 400);

    // Home-college professor selects A1 (individual) & A2 (team as one unit), rejects A3, leaves A4 Pending
    const selectA1 = await fetch(`${baseUrl}/api/v1/registrations/${regA1SelectedId}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${profAToken}` },
      body: JSON.stringify({ status: 'SELECTED' }),
    });
    assert.equal(selectA1.status, 200);

    const selectA2Team = await fetch(
      `${baseUrl}/api/v1/registrations/${regA2TeamSelectedId}/status`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${profAToken}` },
        body: JSON.stringify({ status: 'SELECTED' }),
      },
    );
    assert.equal(selectA2Team.status, 200);

    const rejectA3 = await fetch(`${baseUrl}/api/v1/registrations/${regA3RejectedId}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${profAToken}` },
      body: JSON.stringify({ status: 'NOT_SELECTED' }),
    });
    assert.equal(rejectA3.status, 200);

    // Team leader (stuA2) notified of unified decision
    const notifRes = await fetch(`${baseUrl}/api/v1/notifications`, {
      headers: { Authorization: `Bearer ${stuA2Token}` },
    });
    assert.equal(notifRes.status, 200);
    const notifBody = (await notifRes.json()) as {
      data: { notifications: Array<{ message: string }> };
    };
    assert.equal(
      notifBody.data.notifications.some(
        (n) => n.message.includes('Stage 9 Mavericks') && n.message.includes('Selected'),
      ),
      true,
    );

    // STILL withheld from organising college BEFORE Submit Final List is clicked!
    const orgStillHidden = await fetch(
      `${baseUrl}/api/v1/registrations/organising/events/sample-cult-001/final-list`,
      { headers: { Authorization: `Bearer ${principalBToken}` } },
    );
    assert.equal(orgStillHidden.status, 200);
    const orgStillHiddenBody = (await orgStillHidden.json()) as {
      data: { hasSubmittedFinalList: boolean; selectedEntries: unknown[] };
    };
    assert.equal(orgStillHiddenBody.data.hasSubmittedFinalList, false);
    assert.equal(orgStillHiddenBody.data.selectedEntries.length, 0);

    // Explicit Submit Final List by Branch A professor
    const submitRes = await fetch(
      `${baseUrl}/api/v1/registrations/home-review/events/sample-cult-001/submit-final-list`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${profAToken}` },
      },
    );
    assert.equal(submitRes.status, 201);
    const submitBody = (await submitRes.json()) as {
      data: { submission: { selectedCount: number } };
    };
    assert.equal(submitBody.data.submission.selectedCount, 2);

    // Re-submission blocked (409) & post-submission decision changes locked (409)
    const doubleSubmit = await fetch(
      `${baseUrl}/api/v1/registrations/home-review/events/sample-cult-001/submit-final-list`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${profAToken}` },
      },
    );
    assert.equal(doubleSubmit.status, 409);

    const changeAfterLock = await fetch(`${baseUrl}/api/v1/registrations/${regA4PendingId}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${profAToken}` },
      body: JSON.stringify({ status: 'SELECTED' }),
    });
    assert.equal(changeAfterLock.status, 409);

    // Organising college (Branch B) now sees ONLY A1 and Team A2 (zero A3 Not Selected, zero A4 Pending)
    const orgAfterRes = await fetch(
      `${baseUrl}/api/v1/registrations/organising/events/sample-cult-001/final-list`,
      { headers: { Authorization: `Bearer ${principalBToken}` } },
    );
    assert.equal(orgAfterRes.status, 200);
    const orgAfterBody = (await orgAfterRes.json()) as {
      data: {
        hasSubmittedFinalList: boolean;
        selectedEntries: Array<{ registrationId: string; status: string }>;
      };
    };
    assert.equal(orgAfterBody.data.hasSubmittedFinalList, true);
    const ids = orgAfterBody.data.selectedEntries.map((e) => e.registrationId);
    assert.equal(ids.length, 2);
    assert.equal(ids.includes(regA1SelectedId), true);
    assert.equal(ids.includes(regA2TeamSelectedId), true);
    assert.equal(ids.includes(regA3RejectedId), false);
    assert.equal(ids.includes(regA4PendingId), false);
    assert.equal(orgAfterBody.data.selectedEntries.every((e) => e.status === 'SELECTED'), true);
  });

  it('exports accurate selected-only XLSX (parsed & formula-safe) and PDF exclusively for the organising college', async () => {
    // Branch A professor CANNOT export Branch B's event (403)
    const wrongCollegeExport = await fetch(
      `${baseUrl}/api/v1/registrations/organising/events/sample-cult-001/export?format=xlsx`,
      { headers: { Authorization: `Bearer ${profAToken}` } },
    );
    assert.equal(wrongCollegeExport.status, 403);

    // Download XLSX as organising college (Branch B)
    const xlsxRes = await fetch(
      `${baseUrl}/api/v1/registrations/organising/events/sample-cult-001/export?format=xlsx`,
      { headers: { Authorization: `Bearer ${principalBToken}` } },
    );
    assert.equal(xlsxRes.status, 200);
    assert.equal(
      xlsxRes.headers.get('content-type'),
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    assert.equal(xlsxRes.headers.get('x-content-type-options'), 'nosniff');
    assert.match(xlsxRes.headers.get('content-disposition') ?? '', /\.xlsx"/);

    const xlsxArrayBuf = await xlsxRes.arrayBuffer();
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(xlsxArrayBuf);
    const sheet = workbook.getWorksheet('Final Selected List');
    assert.ok(sheet);

    const allText: string[] = [];
    sheet.eachRow((row) => {
      row.eachCell((cell) => {
        allText.push(String(cell.value ?? ''));
      });
    });
    const combined = allText.join(' | ');
    assert.equal(combined.includes("'=SUM(1+1) Selected A1"), true, 'Formula must be neutralized');
    assert.equal(combined.includes('Stage 9 Mavericks'), true);
    assert.equal(combined.includes('Maverick Member One'), true);
    assert.equal(combined.includes('Rejected Student A3'), false);
    assert.equal(combined.includes('Pending Student A4'), false);
    assert.equal(/attendance|present|absent/i.test(combined), false);

    // Download PDF as organising college (Branch B)
    const pdfRes = await fetch(
      `${baseUrl}/api/v1/registrations/organising/events/sample-cult-001/export?format=pdf`,
      { headers: { Authorization: `Bearer ${principalBToken}` } },
    );
    assert.equal(pdfRes.status, 200);
    assert.equal(pdfRes.headers.get('content-type'), 'application/pdf');
    assert.equal(pdfRes.headers.get('x-content-type-options'), 'nosniff');
    assert.match(pdfRes.headers.get('content-disposition') ?? '', /\.pdf"/);
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    assert.equal(pdfBuf.subarray(0, 5).toString('ascii'), '%PDF-');
    assert.ok(pdfBuf.length > 500);
  });

  it('enforces Stage 9 UI contracts and excludes attendance / present-absent reporting', () => {
    const src = fs.readFileSync('src/pages/professor/ProfessorRegistrationsPage.tsx', 'utf8');
    assert.equal(src.includes('border-l-4'), false);
    assert.match(src, /Submit Final List/);
    assert.match(src, /Download XLSX/);
    assert.match(src, /Download PDF/);
    assert.match(src, /Team decision applies as one unit — no separate member decisions\./);
    assert.match(src, /cannot be edited or deleted by professors/i);
    assert.equal(/attendance|present\/absent|mark present/i.test(src), false);
  });
});
