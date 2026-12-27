/**
 * v4.0 Dynamic AI Announcement Feed & Separate Event-Result Records (Frontend Prototype Fixtures).
 *
 * Rules enforced:
 * - Exactly 3 categories: Upcoming Events, Important Updates, Winners and Achievements.
 * - Event-result / winner records are stored separately from event registrations.
 * - Ticker rows are generated dynamically from approved source records, deduplicated,
 *   expiry-filtered (expired events never appear as upcoming), and sorted by urgency.
 * - At least two clearly labelled Sample records exist per category.
 */

import type { EventSummary } from '../events/api.ts';
import type { PlacementDriveDto } from '../placements/api.ts';

export type AnnouncementCategory =
  | 'Upcoming Events'
  | 'Important Updates'
  | 'Winners and Achievements';

export interface EventResultRecord {
  resultId: string;
  eventId: string;
  eventTitle: string;
  recipientLabel: string;
  resultType: 'Winner' | 'Finalist' | 'Achievement';
  position: 'First' | 'Second' | 'Third' | 'Finalist';
  approvedAt: string;
  approvalStatus: 'APPROVED' | 'DRAFT';
  isSample: true;
}

export interface DynamicAnnouncementItem {
  id: string;
  category: AnnouncementCategory;
  title: string;
  dateTimeLabel: string;
  statusLabel: string;
  targetHref: string;
  sourceType: 'EVENT' | 'PLACEMENT' | 'EVENT_RESULT';
  sourceId: string;
  priority: number; // Lower number = higher urgency
  isSample: boolean;
}

/**
 * Separate approved event-result records (distinct from student accounts & event registrations).
 * Used as the sole source for Winners and Achievements announcements.
 */
export const SAMPLE_APPROVED_EVENT_RESULTS: readonly EventResultRecord[] = [
  {
    resultId: 'res-sample-001',
    eventId: 'evt-sample-tech-01',
    eventTitle: 'Sample Technical Hackathon',
    recipientLabel: 'Demo Team Horizon (Sample Result)',
    resultType: 'Winner',
    position: 'First',
    approvedAt: '2026-12-20T14:30:00.000Z',
    approvalStatus: 'APPROVED',
    isSample: true,
  },
  {
    resultId: 'res-sample-002',
    eventId: 'evt-sample-cult-01',
    eventTitle: 'Sample Cultural Debate Competition',
    recipientLabel: 'Demo Student A. Rao (Sample Result)',
    resultType: 'Winner',
    position: 'Second',
    approvedAt: '2026-12-22T11:00:00.000Z',
    approvalStatus: 'APPROVED',
    isSample: true,
  },
];

interface SampleSourceAnnouncementInput {
  id: string;
  category: AnnouncementCategory;
  sourceType: 'EVENT' | 'PLACEMENT' | 'EVENT_RESULT';
  sourceId: string;
  title: string;
  isoDate: string;
  statusLabel: string;
  targetHref: string;
  priority: number;
  expiresAt?: string;
}

/**
 * Fallback/demo approved source records ensuring at least 2 items per category
 * even for unauthenticated public visitors on the common homepage.
 */
const SAMPLE_SOURCE_ANNOUNCEMENTS: readonly SampleSourceAnnouncementInput[] = [
  {
    id: 'sample-evt-upcoming-1',
    category: 'Upcoming Events',
    sourceType: 'EVENT',
    sourceId: 'evt-demo-workshop-a',
    title: 'Sample Technical Workshop — Cloud & Web Systems (Demo Record A)',
    isoDate: '2027-01-18T10:00:00.000Z',
    statusLabel: 'Upcoming · Sample',
    targetHref: '/events',
    priority: 2,
    expiresAt: '2027-01-18T18:00:00.000Z',
  },
  {
    id: 'sample-evt-upcoming-2',
    category: 'Upcoming Events',
    sourceType: 'EVENT',
    sourceId: 'evt-demo-cultural-b',
    title: 'Sample Cultural Competition — Performing Arts Showcase (Demo Record B)',
    isoDate: '2027-01-24T14:00:00.000Z',
    statusLabel: 'Upcoming · Sample',
    targetHref: '/events',
    priority: 3,
    expiresAt: '2027-01-24T20:00:00.000Z',
  },
  {
    id: 'sample-upd-deadline-1',
    category: 'Important Updates',
    sourceType: 'EVENT',
    sourceId: 'evt-demo-deadline-a',
    title: 'Sample Event Registration Deadline — Verify team entries before cutoff',
    isoDate: '2027-01-12T17:00:00.000Z',
    statusLabel: 'Action Required · Sample',
    targetHref: '/events',
    priority: 1,
    expiresAt: '2027-01-12T23:59:00.000Z',
  },
  {
    id: 'sample-upd-placement-2',
    category: 'Important Updates',
    sourceType: 'PLACEMENT',
    sourceId: 'plc-demo-update-b',
    title: 'Sample Placement Drive Update — Review eligibility and schedule details',
    isoDate: '2027-01-15T09:30:00.000Z',
    statusLabel: 'Information · Sample',
    targetHref: '/placements',
    priority: 2,
    expiresAt: '2027-02-01T23:59:00.000Z',
  },
];

function formatTickerDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'Date unavailable';
  }
  return date.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Dynamically builds the deduplicated, expiry-filtered, priority-ordered announcement feed
 * from approved event records, approved placement drives, and separate approved event-result records.
 */
export function buildDynamicAnnouncementFeed(params?: {
  events?: readonly EventSummary[];
  drives?: readonly PlacementDriveDto[];
  results?: readonly EventResultRecord[];
  now?: Date;
}): DynamicAnnouncementItem[] {
  const nowMs = (params?.now ?? new Date()).getTime();
  const items: DynamicAnnouncementItem[] = [];
  const seenKeys = new Set<string>();

  const pushUnique = (item: DynamicAnnouncementItem) => {
    const key = `${item.category}:${item.sourceType}:${item.sourceId}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    items.push(item);
  };

  // 1. Live approved upcoming events (never classify expired events as upcoming)
  for (const event of params?.events ?? []) {
    const endOrStart = new Date(event.endAt ?? event.startAt).getTime();
    if (Number.isNaN(endOrStart) || endOrStart < nowMs) {
      continue;
    }
    pushUnique({
      id: `evt-${event.eventId}`,
      category: 'Upcoming Events',
      title: `${event.title} (${event.displayCategoryLabel})`,
      dateTimeLabel: formatTickerDate(event.startAt),
      statusLabel: event.isSyntheticSample ? 'Upcoming · Sample' : 'Upcoming',
      targetHref: `/events/${encodeURIComponent(event.eventId)}`,
      sourceType: 'EVENT',
      sourceId: event.eventId,
      priority: 1,
      isSample: Boolean(event.isSyntheticSample),
    });
  }

  // 2. Live approved placement updates
  for (const drive of params?.drives ?? []) {
    if (drive.driveStatus === 'COMPLETED') continue;
    pushUnique({
      id: `plc-${drive.driveId}`,
      category: 'Important Updates',
      title: `Placement Drive: ${drive.companyName} — ${drive.roleTitle}`,
      dateTimeLabel: formatTickerDate(drive.lastUpdatedAt),
      statusLabel: drive.isSyntheticSample
        ? `${drive.driveStatus} · Sample`
        : drive.driveStatus,
      targetHref: `/placements/${encodeURIComponent(drive.driveId)}`,
      sourceType: 'PLACEMENT',
      sourceId: drive.driveId,
      priority: 2,
      isSample: Boolean(drive.isSyntheticSample),
    });
  }

  // 3. Separate approved event-result records (sole source for winners/achievements)
  for (const result of params?.results ?? SAMPLE_APPROVED_EVENT_RESULTS) {
    if (result.approvalStatus !== 'APPROVED') continue;
    pushUnique({
      id: `res-${result.resultId}`,
      category: 'Winners and Achievements',
      title: `${result.position} Position — ${result.recipientLabel} (${result.eventTitle})`,
      dateTimeLabel: formatTickerDate(result.approvedAt),
      statusLabel: result.isSample ? 'Published · Sample' : 'Published',
      targetHref: '/announcements',
      sourceType: 'EVENT_RESULT',
      sourceId: result.resultId,
      priority: 4,
      isSample: result.isSample,
    });
  }

  // 4. Guarantee at least 2 clearly labelled sample items per category for prototype display
  const countCategory = (cat: AnnouncementCategory) =>
    items.filter((i) => i.category === cat).length;

  for (const fallback of SAMPLE_SOURCE_ANNOUNCEMENTS) {
    if (fallback.expiresAt && new Date(fallback.expiresAt).getTime() < nowMs) {
      continue;
    }
    if (countCategory(fallback.category) < 2) {
      pushUnique({
        id: fallback.id,
        category: fallback.category,
        title: fallback.title,
        dateTimeLabel: formatTickerDate(fallback.isoDate),
        statusLabel: fallback.statusLabel,
        targetHref: fallback.targetHref,
        sourceType: fallback.sourceType,
        sourceId: fallback.sourceId,
        priority: fallback.priority,
        isSample: true,
      });
    }
  }

  return items.sort((a, b) => a.priority - b.priority);
}
