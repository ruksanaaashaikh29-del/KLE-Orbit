/**
 * Pure date and event-grouping helpers for the Stage 6 view-only Event Calendar.
 * Uses deterministic UTC YYYY-MM-DD keys so multi-day events and day cells remain
 * consistent across timezones and automated tests.
 */

import type { EventSummary } from '../../modules/events/api.ts';

export interface CalendarDayCell {
  dateKey: string;
  year: number;
  monthIndex: number; // 0 = Jan, 11 = Dec
  dayOfMonth: number;
  inCurrentMonth: boolean;
  events: EventSummary[];
}

export const WEEKDAY_LABELS: readonly string[] = [
  'Sun',
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
];

const MAX_SPAN_DAYS = 60;

export function toUtcDateKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getMonthKey(year: number, monthIndex: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

export function shiftMonth(
  year: number,
  monthIndex: number,
  delta: number,
): { year: number; monthIndex: number } {
  const d = new Date(Date.UTC(year, monthIndex + delta, 1));
  return { year: d.getUTCFullYear(), monthIndex: d.getUTCMonth() };
}

export function formatMonthHeading(year: number, monthIndex: number): string {
  const d = new Date(Date.UTC(year, monthIndex, 1));
  return d.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatDateKeyLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) {
    return dateKey;
  }
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatEventTimeRangeUtc(startAt: string, endAt: string | null): string {
  const start = new Date(startAt);
  if (Number.isNaN(start.getTime())) {
    return 'Time TBD';
  }
  const startTime = start.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  });
  if (!endAt) {
    return `${startTime} UTC`;
  }
  const end = new Date(endAt);
  if (Number.isNaN(end.getTime())) {
    return `${startTime} UTC`;
  }
  const endTime = end.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  });
  if (toUtcDateKey(start) === toUtcDateKey(end)) {
    return `${startTime} – ${endTime} UTC`;
  }
  const endDate = end.toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
  return `${startTime} UTC → ${endDate}, ${endTime} UTC`;
}

/**
 * Keeps only upcoming approved events from the shared EventSummary list.
 * (Backend /api/v1/events already guarantees strictly PUBLISHED status.)
 */
export function filterUpcomingApprovedEvents(events: readonly EventSummary[]): EventSummary[] {
  return events
    .filter((event) => event.lifecycleStatus === 'UPCOMING')
    .slice()
    .sort((a, b) => a.startAt.localeCompare(b.startAt));
}

/**
 * Returns every UTC YYYY-MM-DD key covered by an event (supports multi-day events cleanly).
 */
export function getEventDateKeys(event: Pick<EventSummary, 'startAt' | 'endAt'>): string[] {
  const start = new Date(event.startAt);
  if (Number.isNaN(start.getTime())) {
    return [];
  }
  const startDay = new Date(
    Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()),
  );
  const keys: string[] = [toUtcDateKey(startDay)];

  if (!event.endAt) {
    return keys;
  }
  const end = new Date(event.endAt);
  if (Number.isNaN(end.getTime())) {
    return keys;
  }
  const endDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()));
  if (endDay.getTime() <= startDay.getTime()) {
    return keys;
  }

  let cursor = new Date(startDay.getTime());
  for (let i = 0; i < MAX_SPAN_DAYS; i++) {
    cursor = new Date(cursor.getTime() + 86_400_000);
    if (cursor.getTime() > endDay.getTime()) {
      break;
    }
    keys.push(toUtcDateKey(cursor));
  }
  return keys;
}

export function groupEventsByDateKey(
  events: readonly EventSummary[],
): Map<string, EventSummary[]> {
  const map = new Map<string, EventSummary[]>();
  for (const event of events) {
    for (const key of getEventDateKeys(event)) {
      const existing = map.get(key);
      if (existing) {
        existing.push(event);
      } else {
        map.set(key, [event]);
      }
    }
  }
  return map;
}

export function buildMonthGrid(
  year: number,
  monthIndex: number,
  eventsByDate: ReadonlyMap<string, readonly EventSummary[]>,
): CalendarDayCell[] {
  const firstOfMonth = new Date(Date.UTC(year, monthIndex, 1));
  const startWeekday = firstOfMonth.getUTCDay(); // 0 = Sun
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const totalCells = Math.ceil((startWeekday + daysInMonth) / 7) * 7;

  const grid: CalendarDayCell[] = [];
  for (let idx = 0; idx < totalCells; idx++) {
    const cellDate = new Date(Date.UTC(year, monthIndex, 1 - startWeekday + idx));
    const dateKey = toUtcDateKey(cellDate);
    grid.push({
      dateKey,
      year: cellDate.getUTCFullYear(),
      monthIndex: cellDate.getUTCMonth(),
      dayOfMonth: cellDate.getUTCDate(),
      inCurrentMonth:
        cellDate.getUTCFullYear() === year && cellDate.getUTCMonth() === monthIndex,
      events: [...(eventsByDate.get(dateKey) ?? [])],
    });
  }
  return grid;
}

export function getEventsForMonth(
  events: readonly EventSummary[],
  year: number,
  monthIndex: number,
): EventSummary[] {
  const targetPrefix = getMonthKey(year, monthIndex);
  return events.filter((event) =>
    getEventDateKeys(event).some((key) => key.startsWith(`${targetPrefix}-`)),
  );
}

export function findFirstEventMonth(
  events: readonly EventSummary[],
): { year: number; monthIndex: number; dateKey: string } | null {
  for (const event of events) {
    const start = new Date(event.startAt);
    if (!Number.isNaN(start.getTime())) {
      return {
        year: start.getUTCFullYear(),
        monthIndex: start.getUTCMonth(),
        dateKey: toUtcDateKey(start),
      };
    }
  }
  return null;
}
