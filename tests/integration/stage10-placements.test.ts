import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createApiApp } from '../../server.ts';
import { loadConfig } from '../../server/shared/config.ts';
import { Logger } from '../../server/shared/logger.ts';

let server: http.Server;
let baseUrl: string;

const FORBIDDEN_RESPONSE_KEYS = new Set([
  'marks',
  'marksheet',
  'marksheets',
  'cgpa',
  'gpa',
  'percentage',
  'phone',
  'phonenumber',
  'mobile',
  'email',
  'studentemail',
  'address',
  'homeaddress',
  'document',
  'documents',
  'resume',
  'aadhaar',
  'pan',
  'rollnumber',
]);

function assertNoForbiddenKeys(obj: unknown, path = 'root'): void {
  if (!obj || typeof obj !== 'object') return;
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => assertNoForbiddenKeys(item, `${path}[${idx}]`));
    return;
  }
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    assert.equal(
      FORBIDDEN_RESPONSE_KEYS.has(key.toLowerCase()),
      false,
      `Forbidden private key "${key}" leaked at ${path}`,
    );
    assertNoForbiddenKeys(value, `${path}.${key}`);
  }
}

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

describe('IT-PLC10: Stage 10 Placement Information, Privacy Rules & Placement Officer Management', () => {
  let studentToken: string;
  let profToken: string;
  let officerAToken: string;
  let adminToken: string;

  it('requires authentication for public and management placement endpoints', async () => {
    const pubRes = await fetch(`${baseUrl}/api/v1/placements`);
    assert.equal(pubRes.status, 401);

    const detailRes = await fetch(`${baseUrl}/api/v1/placements/sample-drive-001`);
    assert.equal(detailRes.status, 401);

    const manageRes = await fetch(`${baseUrl}/api/v1/placements/manage/overview`);
    assert.equal(manageRes.status, 401);

    studentToken = await login('student', 'student.demo@kle-sample.edu');
    profToken = await login('professor', 'professor.demo@kle-sample.edu');
    officerAToken = await login('professor', 'placement.officer@kle-sample.edu');
    adminToken = await login('professor', 'admin.demo@kle-sample.edu');
  });

  it('lists published placement drives separately from events and enforces search & branch filters', async () => {
    const res = await fetch(`${baseUrl}/api/v1/placements`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      data: {
        drives: Array<{ driveId: string; companyName: string; hostCollegeId: string; isSyntheticSample: boolean }>;
        outcomes: Array<{
          outcomeId: string;
          disclosureStatus: string;
          studentDisplayName: string | null;
          studentBranch: string | null;
          studentCourse: string | null;
          companyName: string;
        }>;
        isSyntheticSample: boolean;
      };
    };

    assert.equal(body.data.isSyntheticSample, true);
    const driveIds = body.data.drives.map((d) => d.driveId);
    assert.ok(driveIds.includes('sample-drive-001'));
    assert.ok(driveIds.includes('sample-drive-002'));
    assertNoForbiddenKeys(body.data);

    // Events endpoint must remain strictly separate from placement drives
    const eventsRes = await fetch(`${baseUrl}/api/v1/events`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(eventsRes.status, 200);
    const eventsBody = (await eventsRes.json()) as {
      data: {
        events: Array<{
          eventId: string;
          displayCategory: string;
          displayCategoryLabel: string;
        }>;
      };
    };
    const eventIds = eventsBody.data.events.map((e) => e.eventId);
    assert.equal(eventIds.includes('sample-drive-001'), false);
    assert.equal(eventIds.includes('sample-drive-002'), false);
    assert.equal(
      eventsBody.data.events.some(
        (e) =>
          e.displayCategory.toUpperCase().includes('PLACE') ||
          e.displayCategoryLabel.toUpperCase().includes('PLACE'),
      ),
      false,
    );

    // Company search
    const searchRes = await fetch(`${baseUrl}/api/v1/placements?search=Cloud`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(searchRes.status, 200);
    const searchBody = (await searchRes.json()) as typeof body;
    assert.equal(searchBody.data.drives.length, 1);
    assert.equal(searchBody.data.drives[0]?.driveId, 'sample-drive-002');

    // Branch filter
    const branchRes = await fetch(`${baseUrl}/api/v1/placements?collegeId=sample-college-b`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(branchRes.status, 200);
    const branchBody = (await branchRes.json()) as typeof body;
    assert.ok(branchBody.data.drives.every((d) => d.hostCollegeId === 'sample-college-b'));
    assert.ok(branchBody.data.drives.some((d) => d.driveId === 'sample-drive-002'));

    // Combined empty result
    const emptyRes = await fetch(
      `${baseUrl}/api/v1/placements?collegeId=sample-college-a&search=NonExistentCo999`,
      { headers: { Authorization: `Bearer ${studentToken}` } },
    );
    assert.equal(emptyRes.status, 200);
    const emptyBody = (await emptyRes.json()) as typeof body;
    assert.equal(emptyBody.data.drives.length, 0);

    // Invalid collegeId filter -> 400
    const badRes = await fetch(`${baseUrl}/api/v1/placements?collegeId=bad!id$$`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(badRes.status, 400);
  });

  it('enforces privacy and consent rules on public placement outcomes and drive details', async () => {
    const listRes = await fetch(`${baseUrl}/api/v1/placements`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      data: {
        outcomes: Array<{
          outcomeId: string;
          disclosureStatus: string;
          studentDisplayName: string | null;
          studentBranch: string | null;
          studentCourse: string | null;
          companyName: string;
        }>;
      };
    };

    const byId = new Map(listBody.data.outcomes.map((o) => [o.outcomeId, o]));
    // Anonymised outcomes omit student name
    assert.equal(byId.get('sample-outcome-001')?.disclosureStatus, 'ANONYMISED');
    assert.equal(byId.get('sample-outcome-001')?.studentDisplayName, null);
    assert.equal(byId.get('sample-outcome-002')?.disclosureStatus, 'ANONYMISED');
    assert.equal(byId.get('sample-outcome-002')?.studentDisplayName, null);

    // Approved named outcome with BOTH college authorisation AND student consent
    const named = byId.get('sample-outcome-003');
    assert.ok(named, 'sample-outcome-003 should be visible publicly');
    assert.equal(named.disclosureStatus, 'APPROVED_NAMED');
    assert.ok(named.studentDisplayName);
    assert.ok(named.studentBranch);
    assert.ok(named.studentCourse);
    assert.ok(named.companyName);

    // PRIVATE outcome without student consent must NEVER appear publicly
    assert.equal(byId.has('sample-outcome-004'), false, 'PRIVATE outcome leaked publicly!');

    // Drive details return all 4 hiring process stages and no private outcomes
    const detailRes = await fetch(`${baseUrl}/api/v1/placements/sample-drive-001`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(detailRes.status, 200);
    const detailBody = (await detailRes.json()) as {
      data: {
        drive: { stages: Array<{ stageType: string }>; eligibilityDetails: string | null; compensationDetails: string | null };
        outcomes: Array<{ outcomeId: string }>;
      };
    };
    const stageTypes = detailBody.data.drive.stages.map((s) => s.stageType);
    assert.deepEqual(stageTypes, [
      'PRE_PLACEMENT',
      'SCREENING_ASSESSMENT',
      'INTERVIEW',
      'OFFER_OUTCOME',
    ]);
    assert.equal(
      detailBody.data.outcomes.some((o) => o.outcomeId === 'sample-outcome-004'),
      false,
    );
    assertNoForbiddenKeys(detailBody.data);

    // Missing drive returns 404
    const missingRes = await fetch(`${baseUrl}/api/v1/placements/does-not-exist`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(missingRes.status, 404);
  });

  it('restricts Placement Officer management strictly to PLACEMENT_REPRESENTATIVE and SUPER_ADMIN', async () => {
    for (const [label, token] of [
      ['student', studentToken],
      ['regular professor', profToken],
    ] as const) {
      const ov = await fetch(`${baseUrl}/api/v1/placements/manage/overview`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(ov.status, 403, `${label} should get 403 on overview`);

      const createDrive = await fetch(`${baseUrl}/api/v1/placements/manage/drives`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          companyName: 'Blocked Corp',
          roleTitle: 'Engineer',
          roleDescription: 'Unauthorized attempt.',
        }),
      });
      assert.equal(createDrive.status, 403, `${label} should get 403 creating drive`);

      const editDrive = await fetch(`${baseUrl}/api/v1/placements/manage/drives/sample-drive-001`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ roleTitle: 'Tampered' }),
      });
      assert.equal(editDrive.status, 403, `${label} should get 403 editing drive`);

      const createOut = await fetch(`${baseUrl}/api/v1/placements/manage/outcomes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          companyName: 'Blocked Corp',
          roleTitle: 'Engineer',
          outcomeType: 'Selected',
          batchYear: 2026,
          aggregateCount: 1,
          disclosureStatus: 'ANONYMISED',
        }),
      });
      assert.equal(createOut.status, 403, `${label} should get 403 creating outcome`);

      const editOut = await fetch(`${baseUrl}/api/v1/placements/manage/outcomes/sample-outcome-001`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ aggregateCount: 99 }),
      });
      assert.equal(editOut.status, 403, `${label} should get 403 editing outcome`);
    }
  });

  it('enforces branch scoping, consent checks, and forbidden private field rejection for Placement Officers', async () => {
    // Officer A overview is scoped to Branch A
    const ovRes = await fetch(`${baseUrl}/api/v1/placements/manage/overview`, {
      headers: { Authorization: `Bearer ${officerAToken}` },
    });
    assert.equal(ovRes.status, 200);
    const ovBody = (await ovRes.json()) as {
      data: {
        isMainAdmin: boolean;
        assignedCollegeId: string;
        drives: Array<{ driveId: string; hostCollegeId: string }>;
        outcomes: Array<{ outcomeId: string; collegeId: string }>;
      };
    };
    assert.equal(ovBody.data.isMainAdmin, false);
    assert.equal(ovBody.data.assignedCollegeId, 'sample-college-a');
    assert.ok(ovBody.data.drives.every((d) => d.hostCollegeId === 'sample-college-a'));
    assert.ok(ovBody.data.outcomes.every((o) => o.collegeId === 'sample-college-a'));

    // Cross-branch spoofed drive create -> 403
    const spoofRes = await fetch(`${baseUrl}/api/v1/placements/manage/drives`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officerAToken}` },
      body: JSON.stringify({
        companyName: 'Spoof Corp',
        roleTitle: 'Dev',
        roleDescription: 'Attempt to target Branch B.',
        hostCollegeId: 'sample-college-b',
      }),
    });
    assert.equal(spoofRes.status, 403);

    // Cross-branch edit -> 403
    const crossEditRes = await fetch(
      `${baseUrl}/api/v1/placements/manage/drives/sample-drive-002`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officerAToken}` },
        body: JSON.stringify({ roleTitle: 'Cross-Branch Edit' }),
      },
    );
    assert.equal(crossEditRes.status, 403);

    // Forbidden private fields rejected -> 400
    const privateDriveRes = await fetch(`${baseUrl}/api/v1/placements/manage/drives`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officerAToken}` },
      body: JSON.stringify({
        companyName: 'Private Corp',
        roleTitle: 'Engineer',
        roleDescription: 'Valid description.',
        marks: '95%',
        homeAddress: '123 Secret St',
      }),
    });
    assert.equal(privateDriveRes.status, 400);

    const privateOutcomeRes = await fetch(`${baseUrl}/api/v1/placements/manage/outcomes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officerAToken}` },
      body: JSON.stringify({
        companyName: 'Private Corp',
        roleTitle: 'Engineer',
        outcomeType: 'Selected',
        batchYear: 2026,
        aggregateCount: 1,
        disclosureStatus: 'ANONYMISED',
        marksheets: 'secret.pdf',
        phone: '9999999999',
        documents: 'id.pdf',
      }),
    });
    assert.equal(privateOutcomeRes.status, 400);

    // Named outcome without BOTH collegeAuthorised & studentConsentGiven -> 400
    const noConsentRes = await fetch(`${baseUrl}/api/v1/placements/manage/outcomes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officerAToken}` },
      body: JSON.stringify({
        companyName: 'Consent Corp',
        roleTitle: 'Analyst',
        outcomeType: 'Selected',
        batchYear: 2026,
        aggregateCount: 1,
        disclosureStatus: 'APPROVED_NAMED',
        studentDisplayName: 'Sample Student X',
        studentBranch: 'CSE',
        studentCourse: 'B.E.',
        collegeAuthorised: true,
        studentConsentGiven: false,
      }),
    });
    assert.equal(noConsentRes.status, 400);

    // Valid Branch A drive create + edit
    const createDriveRes = await fetch(`${baseUrl}/api/v1/placements/manage/drives`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officerAToken}` },
      body: JSON.stringify({
        companyName: 'Sample FinTech Labs (Placeholder)',
        roleTitle: 'Graduate Analyst',
        roleDescription: 'Synthetic placement drive created in Stage 10 integration test.',
        eligibilityDetails: 'Final-year students from eligible Branch A programs.',
        compensationDetails: 'Placeholder stipend info',
        screeningDetails: 'Online aptitude check.',
        interviewDetails: 'Technical + HR conversation.',
        publicationStatus: 'DRAFT',
      }),
    });
    assert.equal(createDriveRes.status, 201);
    const createdDriveBody = (await createDriveRes.json()) as {
      data: { drive: { driveId: string; publicationStatus: string } };
    };
    const newDriveId = createdDriveBody.data.drive.driveId;
    assert.equal(createdDriveBody.data.drive.publicationStatus, 'DRAFT');

    // Draft drive must NOT be visible to students
    const draftDetailRes = await fetch(`${baseUrl}/api/v1/placements/${newDriveId}`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(draftDetailRes.status, 404);

    // Officer publishes the drive
    const publishRes = await fetch(`${baseUrl}/api/v1/placements/manage/drives/${newDriveId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officerAToken}` },
      body: JSON.stringify({ publicationStatus: 'PUBLISHED', roleTitle: 'Graduate Data Analyst' }),
    });
    assert.equal(publishRes.status, 200);

    const publishedDetailRes = await fetch(`${baseUrl}/api/v1/placements/${newDriveId}`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(publishedDetailRes.status, 200);

    // Create anonymised outcome and then update it to consent-verified APPROVED_NAMED
    const createOutRes = await fetch(`${baseUrl}/api/v1/placements/manage/outcomes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officerAToken}` },
      body: JSON.stringify({
        driveId: newDriveId,
        companyName: 'Sample FinTech Labs (Placeholder)',
        roleTitle: 'Graduate Data Analyst',
        outcomeType: 'Selected',
        batchYear: 2026,
        aggregateCount: 2,
        disclosureStatus: 'ANONYMISED',
      }),
    });
    assert.equal(createOutRes.status, 201);
    const createdOutBody = (await createOutRes.json()) as {
      data: { outcome: { outcomeId: string } };
    };
    const newOutcomeId = createdOutBody.data.outcome.outcomeId;

    // Attempting to update to APPROVED_NAMED without consent -> 400
    const badPatchOutRes = await fetch(
      `${baseUrl}/api/v1/placements/manage/outcomes/${newOutcomeId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officerAToken}` },
        body: JSON.stringify({
          disclosureStatus: 'APPROVED_NAMED',
          studentDisplayName: 'Sample Verified Student',
          studentBranch: 'CSE',
          studentCourse: 'B.E.',
          collegeAuthorised: true,
          studentConsentGiven: false,
        }),
      },
    );
    assert.equal(badPatchOutRes.status, 400);

    // Updating with BOTH collegeAuthorised & studentConsentGiven -> 200
    const okPatchOutRes = await fetch(
      `${baseUrl}/api/v1/placements/manage/outcomes/${newOutcomeId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officerAToken}` },
        body: JSON.stringify({
          disclosureStatus: 'APPROVED_NAMED',
          studentDisplayName: 'Sample Verified Student',
          studentBranch: 'CSE',
          studentCourse: 'B.E.',
          collegeAuthorised: true,
          studentConsentGiven: true,
        }),
      },
    );
    assert.equal(okPatchOutRes.status, 200);

    // SUPER_ADMIN can view all branches in manage/overview
    const adminOvRes = await fetch(`${baseUrl}/api/v1/placements/manage/overview`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminOvRes.status, 200);
    const adminOvBody = (await adminOvRes.json()) as {
      data: { isMainAdmin: boolean; drives: Array<{ hostCollegeId: string }> };
    };
    assert.equal(adminOvBody.data.isMainAdmin, true);
    assert.ok(adminOvBody.data.drives.some((d) => d.hostCollegeId === 'sample-college-a'));
    assert.ok(adminOvBody.data.drives.some((d) => d.hostCollegeId === 'sample-college-b'));
  });

  it('satisfies Stage 10 UI contracts, privacy exclusions, and design-system rules', () => {
    const listSrc = fs.readFileSync('src/pages/placements/PlacementsPage.tsx', 'utf8');
    const detailSrc = fs.readFileSync('src/pages/placement-details/PlacementDetailsPage.tsx', 'utf8');
    const manageSrc = fs.readFileSync('src/pages/placements/PlacementOfficerManagePage.tsx', 'utf8');

    for (const [name, src] of [
      ['PlacementsPage', listSrc],
      ['PlacementDetailsPage', detailSrc],
      ['PlacementOfficerManagePage', manageSrc],
    ] as const) {
      assert.equal(src.includes('border-l-4'), false, `${name} must not use border-l-4`);
      assert.equal(/Apply Now|Submit Application/i.test(src), false, `${name} must not include job applications`);
    }

    // List page: company search, branch filter, mock label, named columns
    assert.match(listSrc, /Search companies or roles/i);
    assert.match(listSrc, /Filter by branch/i);
    assert.match(listSrc, /Mock placement data/i);
    assert.match(listSrc, /Student Name/);
    assert.match(listSrc, /Branch/);
    assert.match(listSrc, /Course/);
    assert.match(listSrc, /Company/);
    assert.match(listSrc, /Manage Placements/);

    // Details page: mock label, stages, eligibility, salary/stipend
    assert.match(detailSrc, /Mock placement record/i);
    assert.match(detailSrc, /Salary \/ Stipend/);
    assert.match(detailSrc, /Eligibility/);
    assert.match(detailSrc, /Selection process/i);

    // Manage page: drive add/edit, result add/edit, consent checkboxes
    assert.match(manageSrc, /Add placement drive/);
    assert.match(manageSrc, /Edit drive/);
    assert.match(manageSrc, /Add placement result/);
    assert.match(manageSrc, /Edit result/);
    assert.match(manageSrc, /Update placement result/);
    assert.match(manageSrc, /College authorisation established/);
    assert.match(manageSrc, /Explicit student consent established/);
  });
});
