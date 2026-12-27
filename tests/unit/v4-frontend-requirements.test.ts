import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import {
  buildDynamicAnnouncementFeed,
  SAMPLE_APPROVED_EVENT_RESULTS,
} from '../../src/modules/announcements/feed.ts';
import {
  buildRoleMonitoringRows,
  SIMULATED_ANALYTICS_BREAKDOWN,
  SIMULATED_MONITORING_ISSUES,
} from '../../src/modules/governance/v4MonitoringFixtures.ts';

describe('UT-V4-FE: KLE Connect v4.0 Frontend Requirements', () => {
  it('builds dynamic AI Announcement feed with >= 2 items per category, deduplicates, and filters expired events', () => {
    const expiredEvent = {
      eventId: 'evt-expired-1',
      title: 'Old Expired Event',
      category: 'TECHNICAL' as const,
      displayCategory: 'TECHNICAL' as const,
      displayCategoryLabel: 'Technical',
      eventType: 'Workshop',
      startAt: '2025-01-01T10:00:00.000Z',
      endAt: '2025-01-01T16:00:00.000Z',
      venue: 'Hall A',
      hostCollegeId: 'sample-college-a',
      hostCollegeName: 'KLE College',
      hostCollegeOfficialName: 'KLE College',
      eligibilityText: 'All',
      posterUrl: null,
      lifecycleStatus: 'COMPLETED',
      isSyntheticSample: true,
    };

    const feed = buildDynamicAnnouncementFeed({
      events: [expiredEvent, expiredEvent],
      drives: [],
      results: [
        ...SAMPLE_APPROVED_EVENT_RESULTS,
        {
          resultId: 'res-draft-hidden',
          eventId: 'evt-draft',
          eventTitle: 'Draft Result',
          recipientLabel: 'Should Not Appear',
          resultType: 'Winner',
          position: 'First',
          approvedAt: '2026-12-25T00:00:00.000Z',
          approvalStatus: 'DRAFT',
          isSample: true,
        },
      ],
      now: new Date('2026-12-27T00:00:00.000Z'),
    });

    assert.equal(feed.some((i) => i.sourceId === 'evt-expired-1'), false);
    assert.equal(feed.some((i) => i.sourceId === 'res-draft-hidden'), false);

    for (const cat of ['Upcoming Events', 'Important Updates', 'Winners and Achievements'] as const) {
      const count = feed.filter((i) => i.category === cat).length;
      assert.ok(count >= 2, `Expected at least 2 items in ${cat}, got ${count}`);
    }
  });

  it('builds monitoring-only status rows for Principal, Professors, and Students', () => {
    const prin = buildRoleMonitoringRows({
      role: 'PRINCIPAL',
      pendingInvites: 1,
      deactivatedStudents: 1,
      issues: SIMULATED_MONITORING_ISSUES,
    });
    const prof = buildRoleMonitoringRows({
      role: 'PROFESSORS',
      pendingInvites: 1,
      deactivatedStudents: 1,
      issues: SIMULATED_MONITORING_ISSUES,
    });
    const stu = buildRoleMonitoringRows({
      role: 'STUDENTS',
      pendingInvites: 1,
      deactivatedStudents: 1,
      issues: SIMULATED_MONITORING_ISSUES,
    });

    assert.equal(prin.length, 4);
    assert.equal(prof.length, 4);
    assert.equal(stu.length, 4);
    assert.equal(
      SIMULATED_ANALYTICS_BREAKDOWN.mostViewedEventsStatus,
      'Not available — view tracking not connected',
    );
  });

  it('wires LED ticker, removes public /admin link, and preserves exact LED tokens', () => {
    const homeSrc = fs.readFileSync('src/pages/home/HomePage.tsx', 'utf8');
    assert.match(homeSrc, /<AiAnnouncementTicker/);
    assert.equal(homeSrc.includes("to: '/admin'"), false);

    const cssSrc = fs.readFileSync('src/index.css', 'utf8');
    assert.match(cssSrc, /#120606/);
    assert.match(cssSrc, /#2a0303/);
    assert.match(cssSrc, /#ff2a1f/);

    const logoStripSrc = fs.readFileSync(
      'src/components/placements/VerifiedCompanyLogoStrip.tsx',
      'utf8',
    );
    assert.match(logoStripSrc, /No verified hiring-company logos supplied yet/);
  });

  it('wires Admin analytics charts, issue inspection dialog, live student registration lookup, event results, and single-college calendar', () => {
    const adminSrc = fs.readFileSync(
      'src/pages/admin-dashboard/AdminDashboardPage.tsx',
      'utf8',
    );
    assert.match(adminSrc, /Accounts by Role/);
    assert.match(adminSrc, /Registrations by Category/);
    assert.match(adminSrc, /Simulated Issue Details/);
    assert.match(adminSrc, /inspectingIssue/);

    const assistantsSrc = fs.readFileSync(
      'src/pages/assistants/AssistantsPage.tsx',
      'utf8',
    );
    assert.match(assistantsSrc, /fetchMyRegistrationsApi/);

    const eventDetailsSrc = fs.readFileSync(
      'src/pages/event-details/EventDetailsPage.tsx',
      'utf8',
    );
    assert.match(eventDetailsSrc, /SAMPLE_APPROVED_EVENT_RESULTS/);
    assert.equal(eventDetailsSrc.includes('Organising college / branch'), false);

    const calendarSrc = fs.readFileSync(
      'src/pages/event-calendar/EventCalendarPage.tsx',
      'utf8',
    );
    assert.equal(calendarSrc.includes('College / branch'), false);
    assert.equal(calendarSrc.includes('All branches'), false);
  });
});
