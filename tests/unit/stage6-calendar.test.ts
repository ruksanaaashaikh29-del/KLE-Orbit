import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import type { EventSummary } from '../../src/modules/events/api.ts';
import {
  buildMonthGrid,
  filterUpcomingApprovedEvents,
  findFirstEventMonth,
  formatMonthHeading,
  getEventDateKeys,
  getEventsForMonth,
  groupEventsByDateKey,
  shiftMonth,
} from '../../src/pages/event-calendar/calendarUtils.ts';

function makeSampleEvent(overrides: Partial<EventSummary> = {}): EventSummary {
  return {
    eventId: 'evt-1',
    title: 'Sample Event',
    posterUrl: null,
    hostCollegeId: 'sample-college-a',
    hostCollegeName: 'Sample Branch A',
    hostCollegeOfficialName: 'Sample Branch A Official',
    startAt: '2027-01-15T09:00:00Z',
    endAt: '2027-01-15T12:00:00Z',
    displayCategory: 'TECHNICAL',
    displayCategoryLabel: 'Technical',
    eventType: 'Workshop',
    eligibilityText: 'Open',
    lifecycleStatus: 'UPCOMING',
    isSyntheticSample: true,
    ...overrides,
  };
}

describe('UT-CAL6: Stage 6 Event Calendar Date Logic, Filters & View-Only Checks', () => {
  it('filters to UPCOMING approved events and sorts chronologically', () => {
    const events: EventSummary[] = [
      makeSampleEvent({ eventId: 'late', startAt: '2027-02-10T10:00:00Z' }),
      makeSampleEvent({ eventId: 'done', lifecycleStatus: 'COMPLETED' }),
      makeSampleEvent({ eventId: 'cancelled', lifecycleStatus: 'CANCELLED' }),
      makeSampleEvent({ eventId: 'early', startAt: '2027-01-15T09:00:00Z' }),
    ];

    const upcoming = filterUpcomingApprovedEvents(events);
    assert.deepEqual(
      upcoming.map((e) => e.eventId),
      ['early', 'late'],
    );
  });

  it('expands multi-day events across every UTC day spanned and handles null endAt', () => {
    const single = makeSampleEvent({ startAt: '2027-02-10T10:00:00Z', endAt: null });
    assert.deepEqual(getEventDateKeys(single), ['2027-02-10']);

    const hackathon = makeSampleEvent({
      eventId: 'hack',
      displayCategory: 'HACKATHON',
      startAt: '2027-01-28T08:30:00Z',
      endAt: '2027-01-29T17:00:00Z',
    });
    assert.deepEqual(getEventDateKeys(hackathon), ['2027-01-28', '2027-01-29']);
  });

  it('builds valid Sun-Sat month grids including leap year February 2028 and empty days', () => {
    const grouped = groupEventsByDateKey([
      makeSampleEvent({ eventId: 'e1', startAt: '2027-01-15T09:00:00Z', endAt: null }),
    ]);

    const jan2027 = buildMonthGrid(2027, 0, grouped);
    assert.equal(jan2027.length % 7, 0);
    const jan15 = jan2027.find((c) => c.dateKey === '2027-01-15');
    const jan16 = jan2027.find((c) => c.dateKey === '2027-01-16');
    assert.equal(jan15?.events.length, 1);
    assert.equal(jan16?.events.length, 0);

    const feb2028 = buildMonthGrid(2028, 1, new Map());
    const inMonthDays = feb2028.filter((c) => c.inCurrentMonth);
    assert.equal(inMonthDays.length, 29);
    assert.equal(formatMonthHeading(2028, 1), 'February 2028');
  });

  it('shifts months across year boundaries and locates the first upcoming event month', () => {
    assert.deepEqual(shiftMonth(2026, 11, 1), { year: 2027, monthIndex: 0 });
    assert.deepEqual(shiftMonth(2027, 0, -1), { year: 2026, monthIndex: 11 });

    const events = [
      makeSampleEvent({ eventId: 'jan', startAt: '2027-01-15T09:00:00Z' }),
      makeSampleEvent({ eventId: 'feb', startAt: '2027-02-10T10:00:00Z' }),
    ];
    assert.deepEqual(findFirstEventMonth(events), {
      year: 2027,
      monthIndex: 0,
      dateKey: '2027-01-15',
    });
    assert.equal(getEventsForMonth(events, 2026, 11).length, 0);
    assert.equal(getEventsForMonth(events, 2027, 1).length, 1);
  });

  it('uses shared fetchEventsApi interface, enforces view-only scope, and excludes registration/attendance/personal-calendar controls', () => {
    const src = fs.readFileSync('src/pages/event-calendar/EventCalendarPage.tsx', 'utf8');

    assert.match(src, /from '\.\.\/\.\.\/modules\/events\/api\.ts'/);
    assert.match(src, /fetchEventsApi/);
    assert.equal(src.includes('fetchStudentDashboardApi'), false);

    for (const label of ['All', 'Hackathons', 'Technical', 'Cultural']) {
      assert.equal(src.includes(label), true, `Missing category filter ${label}`);
    }
    assert.match(src, /College \/ branch/);
    assert.match(src, /View Details/);
    assert.match(src, /\/events\/\$\{encodeURIComponent\(event\.eventId\)\}/);
    assert.match(src, /No events scheduled/);

    assert.equal(src.includes('border-l-4'), false);
    assert.equal(/<form/i.test(src), false);
    assert.equal(/Register now/i.test(src), false);
    assert.equal(/Add to my calendar/i.test(src), false);
    assert.equal(/\.ics/i.test(src), false);
    assert.equal(/mark attendance/i.test(src), false);
  });
});
