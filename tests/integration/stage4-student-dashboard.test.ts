import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createApiApp } from '../../server.ts';
import { loadConfig } from '../../server/shared/config.ts';
import { Logger } from '../../server/shared/logger.ts';
import { matchRoute } from '../../src/app/history.ts';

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

describe('IT-STU4: Stage 4 Student Dashboard, Navigation & Role Access Tests', () => {
  it('blocks unauthenticated access to Student Dashboard API with 401', async () => {
    const res = await fetch(`${baseUrl}/api/v1/identity/student-dashboard`);
    assert.equal(res.status, 401);
  });

  it('returns upcoming events and recent placements for active Student with zero academic/mark fields', async () => {
    const studentToken = await login('student', 'student.demo@kle-sample.edu');
    const res = await fetch(`${baseUrl}/api/v1/identity/student-dashboard`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      success: boolean;
      data: {
        student: { displayName: string };
        upcomingEvents: Array<{ eventId: string; isSyntheticSample: boolean }>;
        recentPlacements: Array<{ driveId: string; isSyntheticSample: boolean }>;
        notifications: unknown[];
        isSyntheticSample: boolean;
      };
    };
    assert.equal(body.success, true);
    assert.equal(body.data.isSyntheticSample, true);
    assert.ok(body.data.upcomingEvents.length >= 2);
    assert.ok(body.data.recentPlacements.length >= 1);
    assert.equal(Array.isArray(body.data.notifications), true);
    assert.equal('marks' in body.data, false);
    assert.equal('attendance' in body.data, false);
    assert.equal('gpa' in body.data, false);
  });

  it('blocks ordinary Professor account from Student Dashboard endpoint with 403', async () => {
    const profToken = await login('professor', 'professor.demo@kle-sample.edu');
    const res = await fetch(`${baseUrl}/api/v1/identity/student-dashboard`, {
      headers: { Authorization: `Bearer ${profToken}` },
    });
    assert.equal(res.status, 403);
  });

  it('wires all 6 documented Student Dashboard navigation items to valid routes', () => {
    const expectedTargets: Array<[string, string]> = [
      ['/events', 'events'],
      ['/placements', 'placements'],
      ['/my-registrations', 'my-registrations'],
      ['/calendar', 'event-calendar'],
      ['/notifications', 'notifications'],
      ['/assistants', 'assistants'],
    ];
    for (const [path, expectedId] of expectedTargets) {
      const matched = matchRoute(path);
      assert.equal(matched.route.id, expectedId, `Expected ${path} to resolve to ${expectedId}`);
      assert.equal(matched.route.showBackButton, true);
    }

    const dashboardSrc = fs.readFileSync(
      'src/pages/student-dashboard/StudentDashboardPage.tsx',
      'utf8',
    );
    for (const label of [
      'Events',
      'Placements',
      'My Registrations',
      'Event Calendar',
      'Notifications',
      'AI Chatbot',
    ]) {
      assert.equal(dashboardSrc.includes(label), true, `Missing nav item ${label}`);
    }
    assert.equal(/\bmarks\b/i.test(dashboardSrc.replace(/excludes marks/i, '')), false);
    assert.equal(/\battendance\b/i.test(dashboardSrc.replace(/attendance, academic records/i, '')), false);
  });

  it('renders v2.0 MyRegistrationsPage with statuses, pending-only cancellation, and zero payment/attendance', () => {
    const myRegSrc = fs.readFileSync(
      'src/pages/my-registrations/MyRegistrationsPage.tsx',
      'utf8',
    );
    const regApiSrc = fs.readFileSync('src/modules/events/registrationApi.ts', 'utf8');
    assert.match(regApiSrc, /Pending/);
    assert.match(regApiSrc, /Selected/);
    assert.match(regApiSrc, /Not Selected/);
    assert.match(myRegSrc, /getRegistrationStatusLabel/);
    assert.match(myRegSrc, /registration\.status === 'PENDING'/);
    assert.match(myRegSrc, /Simulated mock persistence/);
    assert.equal(/payment|attendance|post-event/i.test(myRegSrc), false);
  });
});
