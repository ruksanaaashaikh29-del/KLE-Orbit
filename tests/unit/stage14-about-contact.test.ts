import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import { HEADER_NAV_LINKS, ROUTE_TABLE } from '../../src/app/routes.ts';
import {
  CONTACT_LIMITS,
  ContactValidationError,
  submitSupportInquiryMock,
  validateContactForm,
} from '../../src/modules/contact/supportApi.ts';
import { CLIENT_CONFIG } from '../../src/shared/config/index.ts';

describe('UT-AC14: Stage 14 About & Contact Pages, Validation & Mock Submission', () => {
  it('registers separate /about and /contact routes in navigation and footer', () => {
    const aboutRoute = ROUTE_TABLE.find((r) => r.id === 'about');
    const contactRoute = ROUTE_TABLE.find((r) => r.id === 'contact');

    assert.ok(aboutRoute);
    assert.ok(contactRoute);
    assert.equal(aboutRoute.pattern, '/about');
    assert.equal(contactRoute.pattern, '/contact');
    assert.equal(aboutRoute.showBackButton, true);
    assert.equal(contactRoute.showBackButton, true);
    assert.equal(aboutRoute.showAppChrome, true);
    assert.equal(contactRoute.showAppChrome, true);

    assert.ok(HEADER_NAV_LINKS.some((link) => link.to === '/about' && link.label === 'About'));
    assert.ok(HEADER_NAV_LINKS.some((link) => link.to === '/contact' && link.label === 'Contact'));

    const footerSrc = fs.readFileSync('src/shared/ui/Footer.tsx', 'utf8');
    assert.match(footerSrc, /navigate\('\/about'\)/);
    assert.match(footerSrc, /navigate\('\/contact'\)/);
  });

  it('validates contact form fields accurately including empty, format, and boundary checks', () => {
    // Blank/whitespace input fails every required field
    const emptyErrors = validateContactForm({
      name: '   ',
      email: '',
      subject: '  ',
      message: '',
    });
    assert.ok(emptyErrors.name);
    assert.ok(emptyErrors.email);
    assert.ok(emptyErrors.subject);
    assert.ok(emptyErrors.message);

    // Format and min-length failures
    const invalidErrors = validateContactForm({
      name: 'A',
      email: 'not-an-email',
      subject: 'Hi',
      message: 'Too short',
    });
    assert.match(invalidErrors.name ?? '', /at least/i);
    assert.match(invalidErrors.email ?? '', /valid email/i);
    assert.match(invalidErrors.subject ?? '', /at least/i);
    assert.match(invalidErrors.message ?? '', /at least/i);

    // Single-char TLD rejected
    assert.ok(
      validateContactForm({
        name: 'Student Name',
        email: 'student@kle.e',
        subject: 'Question',
        message: 'This is a valid support message.',
      }).email,
    );

    // Max-length failures
    const overLimitErrors = validateContactForm({
      name: 'N'.repeat(CONTACT_LIMITS.nameMax + 1),
      email: `${'a'.repeat(CONTACT_LIMITS.emailMax)}@example.edu`,
      subject: 'S'.repeat(CONTACT_LIMITS.subjectMax + 1),
      message: 'M'.repeat(CONTACT_LIMITS.messageMax + 1),
    });
    assert.ok(overLimitErrors.name);
    assert.ok(overLimitErrors.email);
    assert.ok(overLimitErrors.subject);
    assert.ok(overLimitErrors.message);

    // Valid input passes with zero errors
    const validErrors = validateContactForm({
      name: '  Aarav Demo  ',
      email: '  aarav.demo@kle-sample.edu ',
      subject: 'Event calendar question',
      message: 'Can you confirm how branch filters work on the calendar page?',
    });
    assert.deepEqual(validErrors, {});
  });

  it('submits valid enquiries through the mock support interface and rejects invalid ones', async () => {
    await assert.rejects(
      () =>
        submitSupportInquiryMock(
          { name: 'A', email: 'bad', subject: 'x', message: 'short' },
          { delayMs: 0 },
        ),
      (err: unknown) => {
        assert.ok(err instanceof ContactValidationError);
        assert.ok(err.fieldErrors.name);
        assert.ok(err.fieldErrors.email);
        assert.ok(err.fieldErrors.subject);
        assert.ok(err.fieldErrors.message);
        return true;
      },
    );

    const first = await submitSupportInquiryMock(
      {
        name: '  Aarav Demo  ',
        email: ' aarav.demo@kle-sample.edu ',
        subject: '  Support enquiry  ',
        message: 'I would like general help navigating KLE Connect pages.',
      },
      { delayMs: 0 },
    );
    const second = await submitSupportInquiryMock(
      {
        name: 'Meera Demo',
        email: 'meera.demo@kle-sample.edu',
        subject: 'Calendar feedback',
        message: 'Thank you for keeping the event calendar easy to browse.',
      },
      { delayMs: 0 },
    );

    assert.equal(first.isSimulated, true);
    assert.equal(first.channel, 'MOCK_SUPPORT_INTERFACE');
    assert.match(first.referenceId, /^SUP-MOCK-/);
    assert.equal(first.name, 'Aarav Demo');
    assert.equal(first.email, 'aarav.demo@kle-sample.edu');
    assert.equal(first.subject, 'Support enquiry');
    assert.equal(Number.isNaN(Date.parse(first.submittedAt)), false);
    assert.notEqual(first.referenceId, second.referenceId);
  });

  it('satisfies About page content requirements and responsive design rules', () => {
    const aboutSrc = fs.readFileSync('src/pages/about/AboutPage.tsx', 'utf8');

    assert.match(aboutSrc, /About KLE Connect/);
    assert.match(aboutSrc, /Bringing KLE branches together/i);
    assert.match(aboutSrc, /'Events'/);
    assert.match(aboutSrc, /'Common Event Calendar'/);
    assert.match(aboutSrc, /'Placement Information'/);
    assert.match(aboutSrc, /'AI Assistance'/);
    assert.match(aboutSrc, /\/events/);
    assert.match(aboutSrc, /\/calendar/);
    assert.match(aboutSrc, /\/placements/);
    assert.match(aboutSrc, /\/assistants/);
    assert.match(aboutSrc, /\/contact/);
    assert.equal(aboutSrc.includes('border-l-4'), false);
    assert.equal(aboutSrc.includes('dangerouslySetInnerHTML'), false);
    assert.equal(/@[a-z0-9-]+\.[a-z]{2,}/i.test(aboutSrc), false, 'Must not invent contact emails');
  });

  it('does not invent official support contacts and keeps Contact form separate from event registration', () => {
    assert.equal(CLIENT_CONFIG.officialSupportContact, null);

    const contactSrc = fs.readFileSync('src/pages/contact/ContactPage.tsx', 'utf8');
    const supportApiSrc = fs.readFileSync('src/modules/contact/supportApi.ts', 'utf8');

    // Documented 4 fields present
    assert.match(contactSrc, /name="name"/);
    assert.match(contactSrc, /name="email"/);
    assert.match(contactSrc, /name="subject"/);
    assert.match(contactSrc, /name="message"/);

    // Honest missing-contact & mock submission labelling
    assert.match(contactSrc, /Official details not yet supplied/i);
    assert.match(contactSrc, /Mock support submission interface/i);
    assert.match(contactSrc, /separate from event registration/i);
    assert.match(contactSrc, /submitSupportInquiryMock/);

    // Responsive grid layout and submission states
    assert.match(contactSrc, /grid-cols-1 gap-6 lg:grid-cols-3/);
    assert.match(contactSrc, /sm:grid-cols-2/);
    assert.match(contactSrc, /submitState === 'submitting'/);
    assert.match(contactSrc, /submitState === 'success'/);
    assert.match(contactSrc, /submitState === 'error'/);

    // Design & security invariants
    assert.equal(contactSrc.includes('border-l-4'), false);
    assert.equal(contactSrc.includes('dangerouslySetInnerHTML'), false);

    // Zero coupling with event registration or fabricated support addresses
    for (const src of [contactSrc, supportApiSrc]) {
      assert.equal(/\/api\/v1\/registrations/.test(src), false);
      assert.equal(/support@|helpdesk@|contact@/i.test(src), false);
      assert.equal(/\+91[\s-]?\d{4,}/.test(src), false);
    }
  });
});
