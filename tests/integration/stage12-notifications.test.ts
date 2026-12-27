import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createApiApp } from '../../server.ts';
import type { RepositoryRegistry } from '../../server/repositories/interfaces.ts';
import { loadConfig } from '../../server/shared/config.ts';
import { Logger } from '../../server/shared/logger.ts';

let server: http.Server;
let baseUrl: string;
let repositoriesRef: RepositoryRegistry;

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
): Promise<{ token: string; userId: string }> {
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
  const body = (await res.json()) as { data: { token: string; user: { userId: string } } };
  return { token: body.data.token, userId: body.data.user.userId };
}

interface NotificationItem {
  notificationId: string;
  recipientUserId: string;
  title: string;
  message: string;
  eventId: string | null;
  driveId?: string | null;
  category?: string;
  organisingCollegeName?: string | null;
  decision: string;
  isRead: boolean;
  deliveryStatus?: string;
}

async function fetchNotifications(token: string) {
  const res = await fetch(`${baseUrl}/api/v1/notifications`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(res.status, 200);
  const body = (await res.json()) as {
    data: { notifications: NotificationItem[]; unreadCount: number; deliveryMode: string };
  };
  return body.data;
}

before(async () => {
  const { app, repositories } = createApiApp({
    config: loadConfig({ NODE_ENV: 'test', DATA_SOURCE_MODE: 'mock', LOG_LEVEL: 'error' }),
    logger: new Logger('error', () => {}),
  });
  repositoriesRef = repositories;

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

describe('IT-NOTIF12: Stage 12 Notification System, Recipients, Deduplication & Navigation', () => {
  let stuA: { token: string; userId: string };
  let stuB: { token: string; userId: string };
  let profAToken: string;
  let principalAToken: string;
  let officerAToken: string;
  let approvedEventId: string;

  it('requires authentication on all notification routes', async () => {
    const getRes = await fetch(`${baseUrl}/api/v1/notifications`);
    assert.equal(getRes.status, 401);

    const readRes = await fetch(`${baseUrl}/api/v1/notifications/some-id/read`, {
      method: 'PATCH',
    });
    assert.equal(readRes.status, 401);

    const readAllRes = await fetch(`${baseUrl}/api/v1/notifications/read-all`, {
      method: 'POST',
    });
    assert.equal(readAllRes.status, 401);

    stuA = await signupStudent('stuA.n12@kle-sample.edu', 'Student Branch A', 'sample-college-a');
    stuB = await signupStudent('stuB.n12@kle-sample.edu', 'Student Branch B', 'sample-college-b');
    profAToken = await login('professor', 'professor.demo@kle-sample.edu');
    principalAToken = await login('professor', 'principal.a@kle-sample.edu');
    officerAToken = await login('professor', 'placement.officer@kle-sample.edu');
  });

  it('notifies all students across KLE branches on approved event and only the professor on rejection', async () => {
    // 1. Professor submits event #1 (to be APPROVED)
    const createOk = await fetch(`${baseUrl}/api/v1/professor/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${profAToken}` },
      body: JSON.stringify({
        title: 'KLE Robotics Open 2027',
        displayCategory: 'TECHNICAL',
        eventType: 'Competition',
        description: 'Cross-branch robotics challenge hosted by Branch A.',
        startAt: '2027-03-10T09:00:00.000Z',
        venue: 'Main Robotics Hall',
        eligibilityText: 'All active KLE engineering students.',
        organiserName: 'Robotics Society',
        organiserContact: 'robotics@kle-sample.edu',
        submitForApproval: true,
      }),
    });
    assert.equal(createOk.status, 201);
    const createdOkBody = (await createOk.json()) as { data: { event: { eventId: string } } };
    approvedEventId = createdOkBody.data.event.eventId;

    // 2. Professor submits event #2 (to be REJECTED)
    const createRej = await fetch(`${baseUrl}/api/v1/professor/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${profAToken}` },
      body: JSON.stringify({
        title: 'Rejected Test Workshop',
        displayCategory: 'CULTURAL',
        eventType: 'Workshop',
        description: 'Workshop that will be rejected by Principal A.',
        startAt: '2027-03-15T10:00:00.000Z',
        venue: 'Auditorium B',
        eligibilityText: 'All students.',
        organiserName: 'Arts Club',
        organiserContact: 'arts@kle-sample.edu',
        submitForApproval: true,
      }),
    });
    assert.equal(createRej.status, 201);
    const createdRejBody = (await createRej.json()) as { data: { event: { eventId: string } } };
    const rejectedEventId = createdRejBody.data.event.eventId;

    // Approve event #1
    const approveRes = await fetch(
      `${baseUrl}/api/v1/principal/events/${approvedEventId}/review`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${principalAToken}` },
        body: JSON.stringify({ decision: 'APPROVE', reviewNote: 'Cleared for KLE Connect.' }),
      },
    );
    assert.equal(approveRes.status, 200);

    // Reject event #2
    const rejectRes = await fetch(
      `${baseUrl}/api/v1/principal/events/${rejectedEventId}/review`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${principalAToken}` },
        body: JSON.stringify({ decision: 'REJECT', reviewNote: 'Venue conflict detected.' }),
      },
    );
    assert.equal(rejectRes.status, 200);

    // Check Branch A student AND Branch B student BOTH received EVENT_APPROVED for event #1 only
    for (const [label, student] of [
      ['Branch A student', stuA],
      ['Branch B student', stuB],
    ] as const) {
      const feed = await fetchNotifications(student.token);
      assert.equal(feed.deliveryMode, 'MOCK_IN_APP');

      const approvedNote = feed.notifications.find(
        (n) => n.category === 'EVENT_APPROVED' && n.eventId === approvedEventId,
      );
      assert.ok(approvedNote, `${label} should receive approved event notification`);
      assert.match(approvedNote.title, /KLE Robotics Open 2027/);
      assert.ok(approvedNote.organisingCollegeName);
      assert.match(approvedNote.message, new RegExp(approvedNote.organisingCollegeName!));
      assert.equal(approvedNote.deliveryStatus, 'DELIVERED');

      // Rejected event must NEVER notify students
      assert.equal(
        feed.notifications.some((n) => n.eventId === rejectedEventId),
        false,
        `${label} must NOT receive notification for rejected event`,
      );
    }

    // Check submitting professor received BOTH APPROVE and REJECT EVENT_DECISION notifications
    const profFeed = await fetchNotifications(profAToken);
    assert.ok(
      profFeed.notifications.some(
        (n) =>
          n.category === 'EVENT_DECISION' &&
          n.eventId === approvedEventId &&
          n.decision === 'APPROVE',
      ),
    );
    assert.ok(
      profFeed.notifications.some(
        (n) =>
          n.category === 'EVENT_DECISION' &&
          n.eventId === rejectedEventId &&
          n.decision === 'REJECT',
      ),
    );
  });

  it('notifies ONLY the team leader on team registration decisions', async () => {
    // Student A (leader) submits team registration listing Student B as a team member name
    const regRes = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${stuA.token}` },
      body: JSON.stringify({
        eventId: approvedEventId,
        registrationType: 'TEAM',
        teamName: 'Team Orion',
        leaderName: 'Student Branch A',
        leaderPhone: '+91 9000012345',
        leaderRegisterNumber: 'REG-A-01',
        leaderSemester: 6,
        members: [
          {
            fullName: 'Student Branch B',
            registerNumber: 'REG-B-01',
            phoneNumber: '+91 9000012346',
            semester: 6,
          },
        ],
      }),
    });
    assert.equal(regRes.status, 201);
    const regBody = (await regRes.json()) as {
      data: { registration: { registrationId: string } };
    };
    const registrationId = regBody.data.registration.registrationId;

    // Home-college (Branch A) professor selects the team
    const decideRes = await fetch(
      `${baseUrl}/api/v1/registrations/${registrationId}/status`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${profAToken}` },
        body: JSON.stringify({ status: 'SELECTED', note: 'Strong robotics portfolio.' }),
      },
    );
    assert.equal(decideRes.status, 200);

    // Team leader receives REGISTRATION_DECISION
    const leaderFeed = await fetchNotifications(stuA.token);
    assert.ok(
      leaderFeed.notifications.some(
        (n) =>
          n.category === 'REGISTRATION_DECISION' &&
          n.eventId === approvedEventId &&
          n.decision === 'APPROVE',
      ),
    );

    // Non-leader member account does NOT receive team decision notification
    const memberFeed = await fetchNotifications(stuB.token);
    assert.equal(
      memberFeed.notifications.some(
        (n) => n.category === 'REGISTRATION_DECISION' && n.eventId === approvedEventId,
      ),
      false,
    );
  });

  it('supports relevant placement updates and never notifies on PRIVATE outcomes', async () => {
    const pubDriveRes = await fetch(`${baseUrl}/api/v1/placements/manage/drives`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officerAToken}` },
      body: JSON.stringify({
        companyName: 'Sample NotifyTech (Placeholder)',
        roleTitle: 'Systems Intern',
        roleDescription: 'Synthetic drive triggering Stage 12 placement notification.',
        publicationStatus: 'PUBLISHED',
      }),
    });
    assert.equal(pubDriveRes.status, 201);
    const pubDriveBody = (await pubDriveRes.json()) as { data: { drive: { driveId: string } } };
    const newDriveId = pubDriveBody.data.drive.driveId;

    // Branch A student gets PLACEMENT_UPDATE with driveId
    const feedA = await fetchNotifications(stuA.token);
    const placeNote = feedA.notifications.find(
      (n) => n.category === 'PLACEMENT_UPDATE' && n.driveId === newDriveId,
    );
    assert.ok(placeNote, 'Branch A student should receive placement drive notification');
    assert.match(placeNote.title, /Sample NotifyTech/);

    // Branch B student does NOT receive Branch A-only placement drive alert
    const feedB = await fetchNotifications(stuB.token);
    assert.equal(
      feedB.notifications.some((n) => n.driveId === newDriveId),
      false,
    );

    // PRIVATE outcome triggers ZERO notifications
    const privOutRes = await fetch(`${baseUrl}/api/v1/placements/manage/outcomes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officerAToken}` },
      body: JSON.stringify({
        driveId: newDriveId,
        companyName: 'SecretPrivateCo',
        roleTitle: 'Analyst',
        outcomeType: 'Selected',
        batchYear: 2026,
        aggregateCount: 1,
        disclosureStatus: 'PRIVATE',
      }),
    });
    assert.equal(privOutRes.status, 201);

    const feedAAfterPriv = await fetchNotifications(stuA.token);
    assert.equal(
      feedAAfterPriv.notifications.some((n) => n.title.includes('SecretPrivateCo')),
      false,
    );
  });

  it('prevents duplicate delivery via dedupeKey and enforces recipient-only read tracking', async () => {
    const first = await repositoriesRef.notifications.append({
      recipientUserId: stuA.userId,
      title: 'Duplicate Guard Check',
      message: 'Should appear only once.',
      eventId: approvedEventId,
      decision: 'INFO',
      category: 'EVENT_APPROVED',
      dedupeKey: 'test-dedupe-unique-1',
    });
    const second = await repositoriesRef.notifications.append({
      recipientUserId: stuA.userId,
      title: 'Duplicate Guard Check',
      message: 'Should appear only once.',
      eventId: approvedEventId,
      decision: 'INFO',
      category: 'EVENT_APPROVED',
      dedupeKey: 'test-dedupe-unique-1',
    });
    assert.equal(first.notificationId, second.notificationId);

    const feedBefore = await fetchNotifications(stuA.token);
    const matching = feedBefore.notifications.filter(
      (n) => n.title === 'Duplicate Guard Check',
    );
    assert.equal(matching.length, 1);
    assert.ok(feedBefore.unreadCount >= 1);

    // Cross-user mark-read attempt returns 404
    const crossRead = await fetch(
      `${baseUrl}/api/v1/notifications/${first.notificationId}/read`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${stuB.token}` },
      },
    );
    assert.equal(crossRead.status, 404);

    // Owner marks one read
    const readOne = await fetch(
      `${baseUrl}/api/v1/notifications/${first.notificationId}/read`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${stuA.token}` },
      },
    );
    assert.equal(readOne.status, 200);
    const readOneBody = (await readOne.json()) as { data: { notification: { isRead: boolean } } };
    assert.equal(readOneBody.data.notification.isRead, true);

    // Owner marks all remaining read
    const readAll = await fetch(`${baseUrl}/api/v1/notifications/read-all`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${stuA.token}` },
    });
    assert.equal(readAll.status, 200);

    const feedAfter = await fetchNotifications(stuA.token);
    assert.equal(feedAfter.unreadCount, 0);
  });

  it('satisfies Stage 12 UI contracts and excludes unapproved messaging providers', () => {
    const src = fs.readFileSync('src/pages/notifications/NotificationsPage.tsx', 'utf8');
    assert.equal(src.includes('border-l-4'), false);
    assert.match(src, /Simulated in-app notifications/i);
    assert.match(src, /No email, SMS, or external messaging provider/i);
    assert.match(src, /View Event Details/);
    assert.match(src, /\/events\/\$\{encodeURIComponent\(note\.eventId\)\}/);
    assert.match(src, /Mark all as read/);
    assert.match(src, /View My Registrations/);
    assert.match(src, /View Approval Status/);
    assert.match(src, /View Placement Drive/);
    // Must not introduce external messaging SDKs
    assert.equal(/twilio|sendgrid|whatsapp-api|firebase-messaging/i.test(src), false);
  });
});
