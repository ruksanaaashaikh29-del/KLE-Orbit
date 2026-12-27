/**
 * Event Discovery & Details Router (Stage 5 — Mock Repository Only).
 *
 * Implements:
 * - GET /api/v1/events        (filterable by collegeId and documented category: ALL, HACKATHON, TECHNICAL, CULTURAL)
 * - GET /api/v1/events/:eventId (detail view with separate organising college and venue fields)
 *
 * Security & Scope Enforcements:
 * - Public read-only browsing allowed strictly for PUBLISHED events (registration & all writes remain auth-gated)
 * - Strictly returns only PUBLISHED events (never leaks DRAFT, SUBMITTED, NEEDS_CORRECTION, REJECTED, or ARCHIVED items)
 * - Returns 404 for both missing and unpublished event IDs (fail-closed, zero existence leakage)
 * - Keeps placements strictly separate (never returned from event endpoints)
 */

import { Router, type NextFunction, type Request, type Response } from 'express';
import type { EventRecord, RepositoryRegistry } from '../../repositories/interfaces.ts';
import { sendSuccess } from '../../shared/api-response.ts';
import { requireAuth } from '../../shared/auth.ts';
import { ForbiddenError, NotFoundError, ValidationError } from '../../shared/errors.ts';
import {
  AccountStatus,
  CategoryScope,
  DataSourceMode,
  EventStatus,
  UserRole,
} from '../../shared/types.ts';
import { isValidId } from '../../shared/validation.ts';

export type EventDisplayCategory = 'HACKATHON' | 'TECHNICAL' | 'CULTURAL';
export type EventFilterCategory = 'ALL' | EventDisplayCategory;

const ALLOWED_FILTER_CATEGORIES: readonly EventFilterCategory[] = [
  'ALL',
  'HACKATHON',
  'TECHNICAL',
  'CULTURAL',
];

const ALLOWED_READ_ROLES: readonly UserRole[] = [
  UserRole.STUDENT,
  UserRole.TEACHER,
  UserRole.CLUB_REPRESENTATIVE,
  UserRole.PLACEMENT_REPRESENTATIVE,
  UserRole.SUPER_ADMIN,
];

const V2_REGISTRATION_OPEN_NOTE =
  'Internal KLE registration is available for active student accounts (simulated mock persistence). No external links or payments are used.';

const V2_REGISTRATION_CLOSED_NOTE =
  'Registration is currently closed for this event based on its lifecycle status.';

export function deriveDisplayCategory(event: EventRecord): EventDisplayCategory {
  if (event.category === CategoryScope.CULTURAL) {
    return 'CULTURAL';
  }
  if (event.eventType.trim().toLowerCase().includes('hackathon')) {
    return 'HACKATHON';
  }
  return 'TECHNICAL';
}

export function getDisplayCategoryLabel(category: EventDisplayCategory): string {
  switch (category) {
    case 'HACKATHON':
      return 'Hackathons';
    case 'TECHNICAL':
      return 'Technical';
    case 'CULTURAL':
      return 'Cultural';
  }
}

function sanitizePosterUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) {
    return null;
  }
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function requireActiveKleMember(req: Request, _res: Response, next: NextFunction): void {
  const principal = req.principal;
  if (!principal) {
    next(new ForbiddenError('Authentication is required to browse KLE events.'));
    return;
  }
  if (principal.accountStatus !== AccountStatus.ACTIVE) {
    next(new ForbiddenError('Your account must be active to access campus events.'));
    return;
  }
  const hasAllowedRole = principal.roles.some((assignment) =>
    ALLOWED_READ_ROLES.includes(assignment.role),
  );
  if (!hasAllowedRole) {
    next(new ForbiddenError('Your account role is not permitted to view campus events.'));
    return;
  }
  next();
}

export function createEventDiscoveryRouter(
  repositories: RepositoryRegistry,
  dataSourceMode: DataSourceMode,
): Router {
  const router = Router();

  router.get(
    '/',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const rawCategory =
          typeof req.query.category === 'string' ? req.query.category.trim().toUpperCase() : 'ALL';
        if (!ALLOWED_FILTER_CATEGORIES.includes(rawCategory as EventFilterCategory)) {
          throw new ValidationError('Invalid event category filter.', {
            category: 'Choose All, Hackathons, Technical, or Cultural.',
          });
        }
        const selectedCategory = rawCategory as EventFilterCategory;

        const rawCollegeId =
          typeof req.query.collegeId === 'string' ? req.query.collegeId.trim() : '';
        let selectedCollegeId: string | null = null;
        if (rawCollegeId && rawCollegeId.toUpperCase() !== 'ALL') {
          if (!isValidId(rawCollegeId)) {
            throw new ValidationError('Invalid college/branch filter.', {
              collegeId: 'Select a valid participating KLE branch.',
            });
          }
          selectedCollegeId = rawCollegeId;
        }

        const [colleges, publishedEvents] = await Promise.all([
          repositories.colleges.listActive(),
          repositories.events.listAllPublished(),
        ]);

        const collegeNames = new Map(colleges.map((c) => [c.collegeId, c.shortName]));
        const collegeOfficialNames = new Map(colleges.map((c) => [c.collegeId, c.officialName]));

        const filtered = publishedEvents
          .filter((event) => {
            if (selectedCollegeId && event.hostCollegeId !== selectedCollegeId) {
              return false;
            }
            if (selectedCategory !== 'ALL' && deriveDisplayCategory(event) !== selectedCategory) {
              return false;
            }
            return true;
          })
          .sort((a, b) => a.startAt.localeCompare(b.startAt))
          .map((event) => {
            const displayCategory = deriveDisplayCategory(event);
            return {
              eventId: event.eventId,
              title: event.title,
              posterUrl: sanitizePosterUrl(event.posterUrl),
              hostCollegeId: event.hostCollegeId,
              hostCollegeName: collegeNames.get(event.hostCollegeId) ?? event.hostCollegeId,
              hostCollegeOfficialName:
                collegeOfficialNames.get(event.hostCollegeId) ?? event.hostCollegeId,
              venue: event.venue,
              startAt: event.startAt,
              endAt: event.endAt,
              displayCategory,
              displayCategoryLabel: getDisplayCategoryLabel(displayCategory),
              eventType: event.eventType,
              eligibilityText: event.eligibilityText,
              lifecycleStatus: event.lifecycleStatus,
              isSyntheticSample: event.isSyntheticSample,
            };
          });

        sendSuccess(
          req,
          res,
          {
            events: filtered,
            colleges: colleges.map((c) => ({
              collegeId: c.collegeId,
              shortName: c.shortName,
              officialName: c.officialName,
              isSyntheticSample: c.isSyntheticSample,
            })),
            appliedFilters: {
              category: selectedCategory,
              collegeId: selectedCollegeId ?? 'ALL',
            },
            availableCategories: [
              { value: 'ALL', label: 'All' },
              { value: 'HACKATHON', label: 'Hackathons' },
              { value: 'TECHNICAL', label: 'Technical' },
              { value: 'CULTURAL', label: 'Cultural' },
            ],
            isSyntheticSample: true,
          },
          dataSourceMode,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/:eventId',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const eventId = req.params.eventId;
        if (!isValidId(eventId)) {
          throw new ValidationError('Invalid event identifier.');
        }

        const event = await repositories.events.findPublishedById(eventId);
        if (!event) {
          throw new NotFoundError('Event not found or not published.');
        }

        const college = await repositories.colleges.findById(event.hostCollegeId);
        const displayCategory = deriveDisplayCategory(event);

        sendSuccess(
          req,
          res,
          {
            event: {
              eventId: event.eventId,
              title: event.title,
              description: event.description,
              posterUrl: sanitizePosterUrl(event.posterUrl),
              hostCollegeId: event.hostCollegeId,
              hostCollegeName: college?.shortName ?? event.hostCollegeId,
              hostCollegeOfficialName: college?.officialName ?? event.hostCollegeId,
              venue: event.venue,
              startAt: event.startAt,
              endAt: event.endAt,
              displayCategory,
              displayCategoryLabel: getDisplayCategoryLabel(displayCategory),
              eventType: event.eventType,
              eligibilityText: event.eligibilityText,
              participationInstructions: event.participationInstructions,
              seatInfo: event.seatInfo,
              teamSizeRule: event.teamSizeRule,
              organiserName: event.organiserName,
              organiserContact: event.organiserContact,
              lifecycleStatus: event.lifecycleStatus,
              lastUpdatedAt: event.lastUpdatedAt,
              registrationAvailable: event.lifecycleStatus === EventStatus.UPCOMING,
              registrationPolicyNote:
                event.lifecycleStatus === EventStatus.UPCOMING
                  ? V2_REGISTRATION_OPEN_NOTE
                  : V2_REGISTRATION_CLOSED_NOTE,
              isSyntheticSample: event.isSyntheticSample,
            },
          },
          dataSourceMode,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
