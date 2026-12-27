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

describe('IT-EVT5: Stage 5 Event Discovery, Filters, Details & Publication Visibility', () => {
  it('blocks unauthenticated access to /api/v1/events and /api/v1/events/:id with 401', async () => {
    const listRes = await fetch(`${baseUrl}/api/v1/events`);
    assert.equal(listRes.status, 401);

    const detailRes = await fetch(`${baseUrl}/api/v1/events/sample-tech-001`);
    assert.equal(detailRes.status, 401);
  });

  it('returns all published events across Hackathons, Technical, and Cultural when category=ALL and excludes unpublished and placement records', async () => {
    const token = await login('student', 'student.demo@kle-sample.edu');
    const res = await fetch(`${baseUrl}/api/v1/events`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.status, 200);

    const body = (await res.json()) as {
      success: boolean;
      data: {
        events: Array<{
          eventId: string;
          displayCategory: string;
          displayCategoryLabel: string;
          hostCollegeId: string;
          hostCollegeName: string;
          startAt: string;
          eligibilityText: string;
          isSyntheticSample: boolean;
        }>;
        availableCategories: Array<{ value: string; label: string }>;
      };
    };

    assert.equal(body.success, true);
    const ids = body.data.events.map((e) => e.eventId);
    assert.deepEqual(ids.sort(), ['sample-cult-001', 'sample-hack-001', 'sample-tech-001']);
    assert.equal(ids.includes('sample-draft-001'), false);
    assert.equal(ids.includes('sample-submitted-001'), false);
    assert.equal(ids.includes('sample-drive-001'), false);

    assert.deepEqual(
      body.data.availableCategories.map((c) => c.label),
      ['All', 'Hackathons', 'Technical', 'Cultural'],
    );
  });

  it('filters strictly by documented categories: Hackathons, Technical, and Cultural', async () => {
    const token = await login('student', 'student.demo@kle-sample.edu');

    const hackRes = await fetch(`${baseUrl}/api/v1/events?category=HACKATHON`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(hackRes.status, 200);
    const hackBody = (await hackRes.json()) as {
      data: { events: Array<{ eventId: string; displayCategory: string }> };
    };
    assert.deepEqual(
      hackBody.data.events.map((e) => e.eventId),
      ['sample-hack-001'],
    );
    assert.equal(hackBody.data.events[0]?.displayCategory, 'HACKATHON');

    const techRes = await fetch(`${baseUrl}/api/v1/events?category=TECHNICAL`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(techRes.status, 200);
    const techBody = (await techRes.json()) as {
      data: { events: Array<{ eventId: string; displayCategory: string }> };
    };
    assert.deepEqual(
      techBody.data.events.map((e) => e.eventId),
      ['sample-tech-001'],
    );

    const cultRes = await fetch(`${baseUrl}/api/v1/events?category=CULTURAL`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(cultRes.status, 200);
    const cultBody = (await cultRes.json()) as {
      data: { events: Array<{ eventId: string; displayCategory: string }> };
    };
    assert.deepEqual(
      cultBody.data.events.map((e) => e.eventId),
      ['sample-cult-001'],
    );
  });

  it('filters by college/branch and handles combined filter returning empty list cleanly', async () => {
    const token = await login('student', 'student.demo@kle-sample.edu');

    const branchBRes = await fetch(`${baseUrl}/api/v1/events?collegeId=sample-college-b`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(branchBRes.status, 200);
    const branchBBody = (await branchBRes.json()) as {
      data: { events: Array<{ eventId: string; hostCollegeId: string }> };
    };
    assert.deepEqual(
      branchBBody.data.events.map((e) => e.eventId),
      ['sample-cult-001'],
    );

    const emptyComboRes = await fetch(
      `${baseUrl}/api/v1/events?collegeId=sample-college-b&category=HACKATHON`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    assert.equal(emptyComboRes.status, 200);
    const emptyComboBody = (await emptyComboRes.json()) as { data: { events: unknown[] } };
    assert.equal(emptyComboBody.data.events.length, 0);
  });

  it('rejects invalid category, collegeId, or eventId query/path parameters with 400', async () => {
    const token = await login('student', 'student.demo@kle-sample.edu');

    const badCat = await fetch(`${baseUrl}/api/v1/events?category=SPORTS`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(badCat.status, 400);

    const badCollege = await fetch(`${baseUrl}/api/v1/events?collegeId=../secret`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(badCollege.status, 400);

    const badId = await fetch(`${baseUrl}/api/v1/events/not!valid$id`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(badId.status, 400);
  });

  it('never leaks DRAFT or SUBMITTED events on Event Details or Student Dashboard', async () => {
    const token = await login('student', 'student.demo@kle-sample.edu');

    const draftRes = await fetch(`${baseUrl}/api/v1/events/sample-draft-001`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(draftRes.status, 404);

    const submittedRes = await fetch(`${baseUrl}/api/v1/events/sample-submitted-001`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(submittedRes.status, 404);

    const dashboardRes = await fetch(`${baseUrl}/api/v1/identity/student-dashboard`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(dashboardRes.status, 200);
    const dashboardBody = (await dashboardRes.json()) as {
      data: { upcomingEvents: Array<{ eventId: string }> };
    };
    const dashIds = dashboardBody.data.upcomingEvents.map((e) => e.eventId);
    assert.equal(dashIds.includes('sample-draft-001'), false);
    assert.equal(dashIds.includes('sample-submitted-001'), false);
  });

  it('returns separate organising college and venue fields, handles missing optional fields, and blocks unapproved registration fields', async () => {
    const token = await login('student', 'student.demo@kle-sample.edu');

    const res = await fetch(`${baseUrl}/api/v1/events/sample-cult-001`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      data: { event: Record<string, unknown> };
    };
    const evt = body.data.event;

    assert.equal(evt.hostCollegeId, 'sample-college-b');
    assert.equal(typeof evt.hostCollegeOfficialName, 'string');
    assert.equal(evt.venue, 'TBD (Placeholder)');
    assert.notEqual(evt.hostCollegeOfficialName, evt.venue);

    assert.equal(evt.posterUrl, null);
    assert.equal(evt.participationInstructions, null);
    assert.equal(evt.seatInfo, null);
    assert.equal(evt.teamSizeRule, null);
    assert.equal(evt.registrationAvailable, true);
    assert.equal('registrationDeadline' in evt, false);
    assert.equal('registrationLink' in evt, false);
    assert.equal('registrationUrl' in evt, false);
  });

  it('enforces Stage 5 UI scope, separate college/venue labels, design rules, and zero registration forms', () => {
    const eventsSrc = fs.readFileSync('src/pages/events/EventsPage.tsx', 'utf8');
    const detailSrc = fs.readFileSync('src/pages/event-details/EventDetailsPage.tsx', 'utf8');

    assert.equal(eventsSrc.includes('border-l-4'), false);
    assert.equal(detailSrc.includes('border-l-4'), false);

    for (const label of ['All', 'Hackathons', 'Technical', 'Cultural']) {
      assert.equal(eventsSrc.includes(label), true, `EventsPage missing category ${label}`);
    }
    assert.match(eventsSrc, /Organising college \/ branch/);
    assert.match(eventsSrc, /Date and time/);
    assert.match(eventsSrc, /Eligibility \/ participation scope/);
    assert.match(eventsSrc, /View Details/);
    assert.match(eventsSrc, /Poster not yet supplied/);
    assert.equal(/<form/i.test(eventsSrc), false);

    assert.match(detailSrc, /Organising college \/ branch/);
    assert.match(detailSrc, /Event venue/);
    assert.match(detailSrc, /Description/);
    assert.match(detailSrc, /Participation instructions/);
    assert.match(detailSrc, /event\.seatInfo &&/);
    assert.match(detailSrc, /event\.teamSizeRule &&/);
    assert.match(detailSrc, /Approved contact details/);
    assert.match(detailSrc, /!event\.registrationAvailable/);
    assert.match(detailSrc, /Registration successful!/);
    assert.match(detailSrc, /Individual/);
    assert.match(detailSrc, /Team/);
    assert.equal(/registrationDeadline/i.test(detailSrc), false);
    assert.equal(/registrationLink/i.test(detailSrc), false);
    assert.equal(/Register now/i.test(detailSrc), false);
  });
});
