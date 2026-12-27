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
  const body = (await res.json()) as { data: { token: string } };
  assert.equal(res.status, 200);
  return body.data.token;
}

async function signupSecondStudent(email: string, fullName: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/v1/identity/students/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName,
      collegeId: 'sample-college-b',
      course: 'BCA',
      email,
      phone: '+91 9000011111',
      password: process.env.MOCK_SEED_PASSWORD ?? 'KleMock!2026',
    }),
  });
  const body = (await res.json()) as { data: { token: string } };
  assert.equal(res.status, 201);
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

describe('IT-REG8: Stage 8 Event Registration & My Registrations Tests', () => {
  let studentAToken: string;
  let studentBToken: string;
  let principalAToken: string;
  let profToken: string;
  let techRegId: string;
  let hackTeamRegId: string;
  let cultRegId: string;

  it('blocks unauthenticated and non-student registration requests (401 / 403)', async () => {
    const unauth = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventId: 'sample-tech-001', registrationType: 'INDIVIDUAL' }),
    });
    assert.equal(unauth.status, 401);

    const unauthMine = await fetch(`${baseUrl}/api/v1/registrations/mine`);
    assert.equal(unauthMine.status, 401);

    profToken = await login('professor', 'professor.demo@kle-sample.edu');
    const profAttempt = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${profToken}`,
      },
      body: JSON.stringify({
        eventId: 'sample-tech-001',
        registrationType: 'INDIVIDUAL',
        fullName: 'Faculty User',
        phoneNumber: '+91 9876543210',
        registerNumber: 'FAC001',
        semester: 1,
      }),
    });
    assert.equal(profAttempt.status, 403);
  });

  it('allows individual registration, blocks duplicate active registration, and rejects unpublished events', async () => {
    studentAToken = await login('student', 'student.demo@kle-sample.edu');
    studentBToken = await signupSecondStudent(
      'student.b.stage8@kle-sample.edu',
      'Sample Student B',
    );
    principalAToken = await login('professor', 'principal.a@kle-sample.edu');

    // Reject unpublished draft event
    const draftRes = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentAToken}`,
      },
      body: JSON.stringify({
        eventId: 'sample-draft-001',
        registrationType: 'INDIVIDUAL',
        fullName: 'Student Demo',
        phoneNumber: '+91 9876543210',
        registerNumber: '01FE22BCS001',
        semester: 5,
      }),
    });
    assert.equal(draftRes.status, 404);

    // Reject invalid input
    const badRes = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentAToken}`,
      },
      body: JSON.stringify({
        eventId: 'sample-tech-001',
        registrationType: 'INDIVIDUAL',
        fullName: 'A',
        phoneNumber: 'bad',
        registerNumber: '',
        semester: 12,
      }),
    });
    assert.equal(badRes.status, 400);

    // Valid individual registration
    const res = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentAToken}`,
      },
      body: JSON.stringify({
        eventId: 'sample-tech-001',
        registrationType: 'INDIVIDUAL',
        fullName: 'Student Demo',
        phoneNumber: '+91 9876543210',
        registerNumber: '01FE22BCS001',
        semester: 5,
      }),
    });
    assert.equal(res.status, 201);
    const body = (await res.json()) as {
      data: {
        message: string;
        registration: {
          registrationId: string;
          eventName: string;
          organisingCollegeName: string;
          status: string;
          registeredAt: string;
          isSyntheticSample: boolean;
        };
      };
    };
    assert.equal(body.data.message, 'Registration successful!');
    assert.equal(body.data.registration.status, 'PENDING');
    assert.equal(body.data.registration.isSyntheticSample, true);
    assert.ok(body.data.registration.eventName.length > 0);
    assert.ok(body.data.registration.organisingCollegeName.length > 0);
    assert.ok(body.data.registration.registeredAt.length > 0);
    techRegId = body.data.registration.registrationId;

    // Duplicate active registration blocked with 409
    const dupRes = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentAToken}`,
      },
      body: JSON.stringify({
        eventId: 'sample-tech-001',
        registrationType: 'INDIVIDUAL',
        fullName: 'Student Demo',
        phoneNumber: '+91 9876543210',
        registerNumber: '01FE22BCS001',
        semester: 5,
      }),
    });
    assert.equal(dupRes.status, 409);
  });

  it('supports team registration with one team leader submitting all members and unified outcome', async () => {
    // Reject team without members
    const missingMembers = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentAToken}`,
      },
      body: JSON.stringify({
        eventId: 'sample-hack-001',
        registrationType: 'TEAM',
        teamName: 'Solo Team',
        leaderName: 'Student Demo',
        leaderPhone: '+91 9876543210',
        leaderRegisterNumber: '01FE22BCS001',
        leaderSemester: 5,
        members: [],
      }),
    });
    assert.equal(missingMembers.status, 400);

    // Valid team registration for Hackathon
    const res = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentAToken}`,
      },
      body: JSON.stringify({
        eventId: 'sample-hack-001',
        registrationType: 'TEAM',
        teamName: 'Campus Builders',
        leaderName: 'Student Demo',
        leaderPhone: '+91 9876543210',
        leaderRegisterNumber: '01FE22BCS001',
        leaderSemester: 5,
        members: [
          { fullName: 'Member Two', registerNumber: '01FE22BCS002', semester: '5' },
          { fullName: 'Member Three', registerNumber: '01FE22BCS003', phoneNumber: '+91 9876543211' },
        ],
      }),
    });
    assert.equal(res.status, 201);
    const body = (await res.json()) as {
      data: {
        registration: {
          registrationId: string;
          registrationType: string;
          teamName: string;
          teamSelectionUnified: boolean;
          members: Array<Record<string, unknown>>;
          status: string;
        };
      };
    };
    assert.equal(body.data.registration.registrationType, 'TEAM');
    assert.equal(body.data.registration.teamName, 'Campus Builders');
    assert.equal(body.data.registration.teamSelectionUnified, true);
    assert.equal(body.data.registration.status, 'PENDING');
    assert.equal(body.data.registration.members.length, 2);
    // Ensure zero per-member selection status fields exist
    for (const member of body.data.registration.members) {
      assert.equal('status' in member, false);
      assert.equal('selected' in member, false);
    }
    hackTeamRegId = body.data.registration.registrationId;
  });

  it('supports multiple independent registrations per student and enforces cross-student privacy', async () => {
    const cultRes = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentAToken}`,
      },
      body: JSON.stringify({
        eventId: 'sample-cult-001',
        registrationType: 'INDIVIDUAL',
        fullName: 'Student Demo',
        phoneNumber: '+91 9876543210',
        registerNumber: '01FE22BCS001',
        semester: 5,
      }),
    });
    assert.equal(cultRes.status, 201);
    const cultBody = (await cultRes.json()) as {
      data: { registration: { registrationId: string } };
    };
    cultRegId = cultBody.data.registration.registrationId;

    // Student A sees all 3 independent registrations
    const mineA = await fetch(`${baseUrl}/api/v1/registrations/mine`, {
      headers: { Authorization: `Bearer ${studentAToken}` },
    });
    assert.equal(mineA.status, 200);
    const bodyA = (await mineA.json()) as { data: { registrations: Array<{ registrationId: string }> } };
    assert.equal(bodyA.data.registrations.length, 3);

    // Student B sees zero of Student A's registrations and gets 403 reading or cancelling them
    const mineB = await fetch(`${baseUrl}/api/v1/registrations/mine`, {
      headers: { Authorization: `Bearer ${studentBToken}` },
    });
    assert.equal(mineB.status, 200);
    const bodyB = (await mineB.json()) as { data: { registrations: unknown[] } };
    assert.equal(bodyB.data.registrations.length, 0);

    const readOther = await fetch(`${baseUrl}/api/v1/registrations/${techRegId}`, {
      headers: { Authorization: `Bearer ${studentBToken}` },
    });
    assert.equal(readOther.status, 403);

    const cancelOther = await fetch(`${baseUrl}/api/v1/registrations/${techRegId}/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${studentBToken}` },
    });
    assert.equal(cancelOther.status, 403);
  });

  it('allows cancellation ONLY while Pending, blocks after Selected/Not Selected, and notifies team leader on unified outcome', async () => {
    // Student cannot self-select (403)
    const selfSelect = await fetch(`${baseUrl}/api/v1/registrations/${hackTeamRegId}/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentAToken}`,
      },
      body: JSON.stringify({ status: 'SELECTED' }),
    });
    assert.equal(selfSelect.status, 403);

    // Cancel pending cultural registration succeeds (200 -> CANCELLED)
    const cancelPending = await fetch(`${baseUrl}/api/v1/registrations/${cultRegId}/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${studentAToken}` },
    });
    assert.equal(cancelPending.status, 200);
    const cancelBody = (await cancelPending.json()) as { data: { registration: { status: string } } };
    assert.equal(cancelBody.data.registration.status, 'CANCELLED');

    // Re-cancelling cancelled registration fails with 409
    const reCancel = await fetch(`${baseUrl}/api/v1/registrations/${cultRegId}/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${studentAToken}` },
    });
    assert.equal(reCancel.status, 409);

    // Same-branch Principal marks team registration SELECTED (unified outcome)
    const selectRes = await fetch(`${baseUrl}/api/v1/registrations/${hackTeamRegId}/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${principalAToken}`,
      },
      body: JSON.stringify({ status: 'SELECTED', note: 'Shortlisted for final round.' }),
    });
    assert.equal(selectRes.status, 200);

    // Student cannot cancel after SELECTED (409)
    const cancelSelected = await fetch(`${baseUrl}/api/v1/registrations/${hackTeamRegId}/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${studentAToken}` },
    });
    assert.equal(cancelSelected.status, 409);

    // Mark individual technical registration NOT_SELECTED
    const rejectRes = await fetch(`${baseUrl}/api/v1/registrations/${techRegId}/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${principalAToken}`,
      },
      body: JSON.stringify({ status: 'NOT_SELECTED' }),
    });
    assert.equal(rejectRes.status, 200);

    // Student cannot cancel after NOT_SELECTED (409)
    const cancelRejected = await fetch(`${baseUrl}/api/v1/registrations/${techRegId}/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${studentAToken}` },
    });
    assert.equal(cancelRejected.status, 409);

    // Team leader (studentA) received unified outcome notification
    const notifRes = await fetch(`${baseUrl}/api/v1/notifications`, {
      headers: { Authorization: `Bearer ${studentAToken}` },
    });
    assert.equal(notifRes.status, 200);
    const notifBody = (await notifRes.json()) as {
      data: { notifications: Array<{ title: string; message: string }> };
    };
    assert.equal(
      notifBody.data.notifications.some(
        (n) => n.message.includes('Campus Builders') && n.message.includes('Selected'),
      ),
      true,
    );
  });

  it('enforces Stage 8 UI contracts, design rules, and out-of-scope exclusions', () => {
    const detailSrc = fs.readFileSync('src/pages/event-details/EventDetailsPage.tsx', 'utf8');
    const myRegSrc = fs.readFileSync('src/pages/my-registrations/MyRegistrationsPage.tsx', 'utf8');

    assert.equal(detailSrc.includes('border-l-4'), false);
    assert.equal(myRegSrc.includes('border-l-4'), false);

    assert.match(detailSrc, /Registration successful!/);
    assert.match(detailSrc, /Full Name/);
    assert.match(detailSrc, /Phone Number/);
    assert.match(detailSrc, /Register Number/);
    assert.match(detailSrc, /Semester/);
    assert.match(detailSrc, /Team Name/);
    assert.match(detailSrc, /Unified team outcome|unified across the entire team/i);
    assert.match(detailSrc, /Simulated mock persistence/);

    const regApiSrc = fs.readFileSync('src/modules/events/registrationApi.ts', 'utf8');
    assert.match(myRegSrc, /Organising college/);
    assert.match(myRegSrc, /Registration date/);
    assert.match(myRegSrc, /getRegistrationStatusLabel/);
    assert.match(regApiSrc, /'Pending'/);
    assert.match(regApiSrc, /'Selected'/);
    assert.match(regApiSrc, /'Not Selected'/);
    assert.match(myRegSrc, /Cancellation is disabled after selection or rejection\./);
    assert.match(myRegSrc, /Unified team outcome — status updates are sent to the team leader\./);
    assert.equal(/attendance|post-event reporting|payment/i.test(myRegSrc), false);
  });
});
