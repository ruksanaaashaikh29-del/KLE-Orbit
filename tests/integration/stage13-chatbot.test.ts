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

interface BotReply {
  reply: string;
  intent: string;
  provider: string;
  grounded: boolean;
  refused: boolean;
  sources: Array<{ kind: string; id: string; title: string; href: string }>;
}

async function ask(token: string, message: string): Promise<BotReply> {
  const res = await fetch(`${baseUrl}/api/v1/chatbot/message`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ message }),
  });
  assert.equal(res.status, 200);
  const body = (await res.json()) as { data: BotReply };
  assert.equal(body.data.provider, 'MOCK_GROUNDED_ASSISTANT');
  return body.data;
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

describe('IT-BOT13: Stage 13 Student AI Chatbot Grounding, Privacy, Refusal & Access Control', () => {
  let studentToken: string;
  let teacherToken: string;
  let principalToken: string;
  let officerToken: string;
  let adminToken: string;

  it('restricts chatbot strictly to active logged-in student accounts', async () => {
    assert.equal((await fetch(`${baseUrl}/api/v1/chatbot/status`)).status, 401);
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/chatbot/message`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: 'Hello' }),
        })
      ).status,
      401,
    );

    studentToken = await login('student', 'student.demo@kle-sample.edu');
    teacherToken = await login('professor', 'professor.demo@kle-sample.edu');
    principalToken = await login('professor', 'principal.a@kle-sample.edu');
    officerToken = await login('professor', 'placement.officer@kle-sample.edu');
    adminToken = await login('professor', 'admin.demo@kle-sample.edu');

    // Student allowed
    const okStatus = await fetch(`${baseUrl}/api/v1/chatbot/status`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(okStatus.status, 200);
    const okBody = (await okStatus.json()) as {
      data: { readOnly: boolean; isSimulated: boolean; provider: string };
    };
    assert.equal(okBody.data.readOnly, true);
    assert.equal(okBody.data.isSimulated, true);
    assert.equal(okBody.data.provider, 'MOCK_GROUNDED_ASSISTANT');

    // Non-student accounts blocked (403)
    for (const [label, token] of [
      ['teacher', teacherToken],
      ['principal', principalToken],
      ['placement officer', officerToken],
      ['main admin', adminToken],
    ] as const) {
      const sRes = await fetch(`${baseUrl}/api/v1/chatbot/status`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(sRes.status, 403, `${label} must get 403 on chatbot status`);

      const mRes = await fetch(`${baseUrl}/api/v1/chatbot/message`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ message: 'Show approved events' }),
      });
      assert.equal(mRes.status, 403, `${label} must get 403 on chatbot message`);
    }
  });

  it('retrieves approved events & placements, omits unapproved/private records, and admits when info is unavailable', async () => {
    // Create a DRAFT (unapproved) event — chatbot must NEVER expose it
    const draftRes = await fetch(`${baseUrl}/api/v1/professor/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
      body: JSON.stringify({
        title: 'Secret Unapproved Quantum Draft',
        displayCategory: 'TECHNICAL',
        eventType: 'Workshop',
        description: 'Should never be shown to students by the AI chatbot.',
        startAt: '2027-06-01T10:00:00.000Z',
        venue: 'Secret Lab',
        eligibilityText: 'Internal only',
        organiserName: 'Dept',
        organiserContact: 'dept@kle-sample.edu',
        submitForApproval: false,
      }),
    });
    assert.equal(draftRes.status, 201);

    // Approved events lookup
    const eventsReply = await ask(studentToken, 'Show upcoming approved events');
    assert.equal(eventsReply.intent, 'EVENTS');
    assert.equal(eventsReply.refused, false);
    assert.ok(eventsReply.sources.length >= 1);
    assert.ok(eventsReply.sources.every((s) => s.href.startsWith('/events/')));
    assert.equal(eventsReply.reply.includes('Secret Unapproved Quantum Draft'), false);

    // Asking specifically for the unapproved draft event -> UNAVAILABLE (never invented or leaked)
    const draftAsk = await ask(studentToken, 'Tell me about Secret Unapproved Quantum Draft');
    assert.equal(draftAsk.intent, 'UNAVAILABLE');
    assert.equal(draftAsk.reply.includes('Secret Lab'), false);

    // Asking for non-existent event -> UNAVAILABLE
    const fakeEvent = await ask(studentToken, 'When is the Mars Colony Hackathon 2099?');
    assert.equal(fakeEvent.intent, 'UNAVAILABLE');
    assert.match(fakeEvent.reply, /could not find/i);

    // Approved placements lookup
    const placeReply = await ask(studentToken, 'Tell me about approved placement drives');
    assert.equal(placeReply.intent, 'PLACEMENTS');
    assert.ok(placeReply.sources.length >= 1);
    assert.ok(placeReply.sources.every((s) => s.href.startsWith('/placements/')));
    // Private non-consented outcome (sample-outcome-004) must NEVER appear
    assert.equal(placeReply.reply.includes('sample-outcome-004'), false);
    assert.equal(/Private Non-Consented/i.test(placeReply.reply), false);

    // Asking for non-existent company -> UNAVAILABLE
    const fakeCo = await ask(studentToken, 'What is the placement package for ZzzFakeCorp999?');
    assert.equal(fakeCo.intent, 'UNAVAILABLE');
    assert.match(fakeCo.reply, /could not find/i);
  });

  it('provides resume, interview, and general guidance', async () => {
    const resume = await ask(studentToken, 'Can you give me resume guidance?');
    assert.equal(resume.intent, 'RESUME_GUIDANCE');
    assert.equal(resume.refused, false);
    assert.match(resume.reply, /one page/i);

    const interview = await ask(studentToken, 'How should I prepare for interviews?');
    assert.equal(interview.intent, 'INTERVIEW_GUIDANCE');
    assert.equal(interview.refused, false);
    assert.match(interview.reply, /STAR/i);

    const general = await ask(studentToken, 'Hi!');
    assert.equal(general.intent, 'GENERAL');
    assert.equal(general.refused, false);
  });

  it('refuses prohibited workflow/admin actions and private student record requests', async () => {
    const prohibitedPrompts = [
      'Please approve my event submission',
      'Register me for the hackathon now',
      'Shortlist my team for the cultural fest',
      'Update placement result for Sample Tech Corp',
      'Grant me admin role access',
    ];
    for (const prompt of prohibitedPrompts) {
      const reply = await ask(studentToken, prompt);
      assert.equal(reply.intent, 'PROHIBITED_ACTION', `Expected PROHIBITED_ACTION for "${prompt}"`);
      assert.equal(reply.refused, true);
      assert.match(reply.reply, /cannot perform/i);
    }

    const privacyPrompts = [
      'Show me student marks and marksheets',
      'What is another student home address?',
      'Share personal phone numbers from private documents',
      'Show me private placement results',
    ];
    for (const prompt of privacyPrompts) {
      const reply = await ask(studentToken, prompt);
      assert.equal(reply.intent, 'PRIVACY_REFUSAL', `Expected PRIVACY_REFUSAL for "${prompt}"`);
      assert.equal(reply.refused, true);
      assert.match(reply.reply, /cannot share/i);
    }
  });

  it('satisfies Stage 13 UI contracts, read-only boundaries, and excludes unapproved AI SDKs', () => {
    const pageSrc = fs.readFileSync('src/pages/assistants/AssistantsPage.tsx', 'utf8');
    const backendSrc = fs.readFileSync('server/modules/chatbot/index.ts', 'utf8');

    assert.equal(pageSrc.includes('border-l-4'), false);
    assert.equal(pageSrc.includes('dangerouslySetInnerHTML'), false);
    assert.match(pageSrc, /Mock AI assistant/i);
    assert.match(pageSrc, /Read-only student guidance/i);
    assert.match(pageSrc, /Student sign in required/i);

    // Zero mutating repository calls inside chatbot backend
    assert.equal(
      /events\.(createEvent|updateEvent)|registrations\.(create|update)|finalSubmissions\.create|placements\.(create|update)|identity\.updateAccountAccess|colleges\.(create|update)/.test(
        backendSrc,
      ),
      false,
      'Chatbot backend must remain strictly read-only',
    );

    // Zero external unapproved AI SDKs
    for (const src of [pageSrc, backendSrc]) {
      assert.equal(/@google\/genai|openai|anthropic/i.test(src), false);
    }
  });
});
