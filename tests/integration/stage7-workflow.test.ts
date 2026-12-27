import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createApiApp } from '../../server.ts';
import { loadConfig } from '../../server/shared/config.ts';
import { Logger } from '../../server/shared/logger.ts';

let server: http.Server;
let baseUrl: string;

const VALID_PNG_BASE64 = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
]).toString('base64');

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

function makeEventPayload(overrides: Record<string, unknown> = {}) {
  return {
    title: 'Stage 7 Branch A Workshop',
    displayCategory: 'TECHNICAL',
    eventType: 'Workshop',
    description: 'Testing full Stage 7 professor creation and Principal approval lifecycle.',
    startAt: '2027-04-10T09:00:00.000Z',
    endAt: '2027-04-10T12:00:00.000Z',
    venue: 'Auditorium Hall 2',
    eligibilityText: 'Open to Branch A students',
    organiserName: 'CS Department Club',
    organiserContact: 'cs-club@kle-sample.edu',
    posterUrl: null,
    participationInstructions: 'Bring laptop.',
    seatInfo: '60 seats',
    teamSizeRule: 'Individual',
    submitForApproval: false,
    ...overrides,
  };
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

describe('IT-WF7: Stage 7 Professor Event Management & Principal Approval Lifecycle', () => {
  it('enforces role separation: Main Admin, ordinary professors, and students cannot access Principal Event Approvals', async () => {
    const studentToken = await login('student', 'student.demo@kle-sample.edu');
    const profToken = await login('professor', 'professor.demo@kle-sample.edu');
    const adminToken = await login('professor', 'admin.demo@kle-sample.edu');

    for (const token of [studentToken, profToken, adminToken]) {
      const res = await fetch(`${baseUrl}/api/v1/principal/event-submissions`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 403);
    }

    // Main Admin also cannot create branch events using professor endpoints
    const adminCreate = await fetch(`${baseUrl}/api/v1/professor/events`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(makeEventPayload()),
    });
    assert.equal(adminCreate.status, 403);
  });

  it('restricts professors to their assigned branch and validates poster magic bytes', async () => {
    const profToken = await login('professor', 'professor.demo@kle-sample.edu');

    // Spoofing Branch B must fail with 403
    const spoofRes = await fetch(`${baseUrl}/api/v1/professor/events`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${profToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(makeEventPayload({ hostCollegeId: 'sample-college-b' })),
    });
    assert.equal(spoofRes.status, 403);

    // Fake disguised HTML bytes claiming image/png must fail with 400
    const badPosterRes = await fetch(`${baseUrl}/api/v1/professor/event-posters`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${profToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        mimeType: 'image/png',
        dataBase64: Buffer.from('<script>alert(1)</script>').toString('base64'),
      }),
    });
    assert.equal(badPosterRes.status, 400);

    // Valid PNG magic bytes succeed and serve back safely with nosniff
    const goodPosterRes = await fetch(`${baseUrl}/api/v1/professor/event-posters`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${profToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        mimeType: 'image/png',
        dataBase64: VALID_PNG_BASE64,
      }),
    });
    assert.equal(goodPosterRes.status, 201);
    const posterData = (await goodPosterRes.json()) as { data: { posterUrl: string } };
    const fetchPoster = await fetch(`${baseUrl}${posterData.data.posterUrl}`);
    assert.equal(fetchPoster.status, 200);
    assert.equal(fetchPoster.headers.get('content-type'), 'image/png');
    assert.equal(fetchPoster.headers.get('x-content-type-options'), 'nosniff');
  });

  it('runs complete draft -> submit -> edit while pending -> reject -> correct & resubmit -> approve & publish -> notify lifecycle', async () => {
    const profToken = await login('professor', 'professor.demo@kle-sample.edu');
    const principalAToken = await login('professor', 'principal.a@kle-sample.edu');
    const principalBToken = await login('professor', 'principal.b@kle-sample.edu');
    const studentToken = await login('student', 'student.demo@kle-sample.edu');

    // 1. Save Draft (invisible to students)
    const createRes = await fetch(`${baseUrl}/api/v1/professor/events`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${profToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(makeEventPayload({ title: 'Lifecycle Test Event v1' })),
    });
    assert.equal(createRes.status, 201);
    const created = ((await createRes.json()) as { data: { event: { eventId: string; publicationStatus: string } } }).data.event;
    assert.equal(created.publicationStatus, 'DRAFT');

    // Student cannot see draft
    assert.equal(
      (await fetch(`${baseUrl}/api/v1/events/${created.eventId}`, {
        headers: { Authorization: `Bearer ${studentToken}` },
      })).status,
      404,
    );

    // 2. Submit for Principal approval
    const submitRes = await fetch(`${baseUrl}/api/v1/professor/events/${created.eventId}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${profToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(makeEventPayload({ title: 'Lifecycle Test Event v2', submitForApproval: true })),
    });
    assert.equal(submitRes.status, 200);
    assert.equal(
      ((await submitRes.json()) as { data: { event: { publicationStatus: string } } }).data.event.publicationStatus,
      'SUBMITTED',
    );

    // 3. Edit while awaiting approval (stays SUBMITTED)
    const editPendingRes = await fetch(`${baseUrl}/api/v1/professor/events/${created.eventId}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${profToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(
        makeEventPayload({ title: 'Lifecycle Test Event v3 (Pending Edit)', submitForApproval: false }),
      ),
    });
    assert.equal(editPendingRes.status, 200);
    assert.equal(
      ((await editPendingRes.json()) as { data: { event: { publicationStatus: string } } }).data.event.publicationStatus,
      'SUBMITTED',
    );

    // 4. Branch B Principal CANNOT approve Branch A event
    const crossBranchRes = await fetch(`${baseUrl}/api/v1/principal/events/${created.eventId}/review`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${principalBToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ decision: 'APPROVE' }),
    });
    assert.equal(crossBranchRes.status, 403);

    // 5. Reject without note must fail (400), reject with guidance succeeds
    const rejectNoNote = await fetch(`${baseUrl}/api/v1/principal/events/${created.eventId}/review`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${principalAToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ decision: 'REJECT', reviewNote: '' }),
    });
    assert.equal(rejectNoNote.status, 400);

    const rejectRes = await fetch(`${baseUrl}/api/v1/principal/events/${created.eventId}/review`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${principalAToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ decision: 'REJECT', reviewNote: 'Specify exact lab room number.' }),
    });
    assert.equal(rejectRes.status, 200);
    assert.equal(
      ((await rejectRes.json()) as { data: { event: { publicationStatus: string } } }).data.event.publicationStatus,
      'REJECTED',
    );

    // Still hidden from students after rejection
    assert.equal(
      (await fetch(`${baseUrl}/api/v1/events/${created.eventId}`, {
        headers: { Authorization: `Bearer ${studentToken}` },
      })).status,
      404,
    );

    // 6. Correct & resubmit
    const resubmitRes = await fetch(`${baseUrl}/api/v1/professor/events/${created.eventId}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${profToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(
        makeEventPayload({
          title: 'Lifecycle Test Event Final',
          venue: 'Computer Lab 204',
          submitForApproval: true,
        }),
      ),
    });
    assert.equal(resubmitRes.status, 200);
    assert.equal(
      ((await resubmitRes.json()) as { data: { event: { publicationStatus: string } } }).data.event.publicationStatus,
      'SUBMITTED',
    );

    // 7. Branch A Principal approves & publishes
    const approveRes = await fetch(`${baseUrl}/api/v1/principal/events/${created.eventId}/review`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${principalAToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ decision: 'APPROVE', reviewNote: 'Approved for publication.' }),
    });
    assert.equal(approveRes.status, 200);

    // Now visible to students!
    const studentDetail = await fetch(`${baseUrl}/api/v1/events/${created.eventId}`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(studentDetail.status, 200);
    assert.equal(
      ((await studentDetail.json()) as { data: { event: { venue: string } } }).data.event.venue,
      'Computer Lab 204',
    );

    // Submitting professor received notifications (rejection + approval)
    const notifRes = await fetch(`${baseUrl}/api/v1/notifications`, {
      headers: { Authorization: `Bearer ${profToken}` },
    });
    assert.equal(notifRes.status, 200);
    const notifList = ((await notifRes.json()) as { data: { notifications: Array<{ eventId: string; decision: string }> } }).data.notifications;
    const forEvent = notifList.filter((n) => n.eventId === created.eventId);
    assert.ok(forEvent.some((n) => n.decision === 'REJECT'));
    assert.ok(forEvent.some((n) => n.decision === 'APPROVE'));

    // 8. Major edit proposal on published event preserves live version when REJECTED
    const proposeRes = await fetch(`${baseUrl}/api/v1/professor/events/${created.eventId}/propose-edit`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${profToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(
        makeEventPayload({
          title: 'Lifecycle Test Event Final',
          venue: 'Main Stadium (Proposed)',
          changeSummary: 'Shift venue to stadium',
        }),
      ),
    });
    assert.equal(proposeRes.status, 201);

    // While proposal is pending, student STILL sees Computer Lab 204
    const liveWhilePending = await fetch(`${baseUrl}/api/v1/events/${created.eventId}`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(
      ((await liveWhilePending.json()) as { data: { event: { venue: string } } }).data.event.venue,
      'Computer Lab 204',
    );

    // Principal rejects proposed change -> live published version MUST stay Computer Lab 204
    const rejectPropRes = await fetch(
      `${baseUrl}/api/v1/principal/events/${created.eventId}/proposals/review`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${principalAToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ decision: 'REJECT', reviewNote: 'Stadium is unavailable.' }),
      },
    );
    assert.equal(rejectPropRes.status, 200);

    const liveAfterReject = await fetch(`${baseUrl}/api/v1/events/${created.eventId}`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(
      ((await liveAfterReject.json()) as { data: { event: { venue: string } } }).data.event.venue,
      'Computer Lab 204',
    );
  });

  it('blocks Principal self-approval of their own submitted event', async () => {
    const principalAToken = await login('professor', 'principal.a@kle-sample.edu');

    const ownCreate = await fetch(`${baseUrl}/api/v1/professor/events`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${principalAToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(
        makeEventPayload({ title: 'Self-Submitted By Principal A', submitForApproval: true }),
      ),
    });
    assert.equal(ownCreate.status, 201);
    const ownEventId = ((await ownCreate.json()) as { data: { event: { eventId: string } } }).data.event.eventId;

    const selfApprove = await fetch(`${baseUrl}/api/v1/principal/events/${ownEventId}/review`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${principalAToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ decision: 'APPROVE' }),
    });
    assert.equal(selfApprove.status, 403);
  });

  it('verifies Stage 7 Professor Dashboard navigation and honest scope-conflict placeholder', () => {
    const dashSrc = fs.readFileSync(
      'src/pages/representative-dashboard/RepresentativeDashboardPage.tsx',
      'utf8',
    );
    for (const label of [
      'Add Event',
      'Edit Event',
      'Manage Registrations / Shortlisting',
      'Event Approval Status',
    ]) {
      assert.equal(dashSrc.includes(label), true, `Missing Professor Dashboard nav: ${label}`);
    }

    const regSrc = fs.readFileSync('src/pages/professor/ProfessorRegistrationsPage.tsx', 'utf8');
    assert.match(regSrc, /Submit Final List/);
    assert.match(regSrc, /Download XLSX/);
    assert.match(regSrc, /Download PDF/);
    assert.equal(regSrc.includes('border-l-4'), false);

    const principalSrc = fs.readFileSync('src/pages/principal/PrincipalApprovalsPage.tsx', 'utf8');
    assert.match(principalSrc, /Main Admin and Branch Principal are separate roles/);
    assert.equal(principalSrc.includes('border-l-4'), false);
  });
});
