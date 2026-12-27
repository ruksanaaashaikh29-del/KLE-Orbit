/**
 * Stage 7 Event Management & Principal Approval Router (Mock Repository Only).
 *
 * Security & Lifecycle Enforcements:
 * - Professors may ONLY create and manage events for their own assigned branch.
 * - Direct edits allowed for DRAFT, SUBMITTED (awaiting approval), NEEDS_CORRECTION, and REJECTED events.
 * - Published events NEVER mutate directly from professor edits; major changes create a pendingEditProposal
 *   that requires same-branch Principal approval while preserving the live approved version.
 * - If a proposed change is rejected or needs correction, the previously approved published version stays intact.
 * - Main Admin (SUPER_ADMIN) and Branch Principal are DISTINCT roles:
 *     * ONLY a Branch Principal (never Main Admin, never an ordinary professor) may approve branch events.
 *     * Principals are restricted strictly to their OWN branch's submissions.
 *     * Self-approval is always blocked (403).
 * - Events are published across KLE Connect ONLY after Principal approval.
 * - Every Principal decision notifies the submitting professor and writes an audit trail record.
 * - Poster uploads verify MIME type, size limit (<= 500 KB), and binary magic bytes (PNG/JPEG/WEBP).
 */

import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type {
  EventEditProposalRecord,
  EventMutableFields,
  EventRecord,
  RepositoryRegistry,
} from '../../repositories/interfaces.ts';
import { sendSuccess } from '../../shared/api-response.ts';
import {
  canPrincipalReviewEvent,
  getBranchPrincipalCollegeId,
  isMainAdmin,
  requireApprovedProfessor,
  requireAuth,
  requireBranchPrincipalOnly,
} from '../../shared/auth.ts';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../shared/errors.ts';
import {
  AccountStatus,
  AnnouncementPriority,
  CategoryScope,
  ContentStatus,
  DataSourceMode,
  EventStatus,
  UserRole,
} from '../../shared/types.ts';
import { isNonEmptyString, isValidId } from '../../shared/validation.ts';

const MAX_POSTER_BYTES = 500 * 1024;
const ALLOWED_POSTER_MIME = new Map<string, string>([
  ['image/png', 'image/png'],
  ['image/jpeg', 'image/jpeg'],
  ['image/webp', 'image/webp'],
]);

const MAJOR_CHANGE_FIELDS: ReadonlyArray<keyof EventMutableFields> = [
  'title',
  'category',
  'eventType',
  'description',
  'startAt',
  'endAt',
  'venue',
  'eligibilityText',
  'participationInstructions',
  'seatInfo',
  'teamSizeRule',
  'organiserName',
  'organiserContact',
  'posterUrl',
  'lifecycleStatus',
];

interface StoredPoster {
  mimeType: string;
  bytes: Buffer;
}

export interface EventWorkflowRouters {
  posterReadRouter: Router;
  professorRouter: Router;
  principalRouter: Router;
  notificationsRouter: Router;
}

function detectImageMagicBytes(bytes: Buffer): string | null {
  if (bytes.length < 12) {
    return null;
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // WEBP: RIFF....WEBP
  if (
    bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
    bytes.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

function sanitizeOptionalText(value: unknown, maxLength: number): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  return trimmed.slice(0, maxLength);
}

function sanitizePosterPath(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') {
    return null;
  }
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed.startsWith('/api/v1/events/posters/') && !trimmed.includes('..')) {
    return trimmed;
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.includes('..')) {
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

function validateAndParseEventPayload(
  body: Record<string, unknown>,
): { fields: EventMutableFields; displayCategory: 'HACKATHON' | 'TECHNICAL' | 'CULTURAL' } {
  const errors: Record<string, string> = {};

  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!isNonEmptyString(title, 160)) {
    errors.title = 'Event name is required (max 160 characters).';
  }

  const rawCategory =
    typeof body.displayCategory === 'string'
      ? body.displayCategory.trim().toUpperCase()
      : typeof body.category === 'string'
        ? body.category.trim().toUpperCase()
        : '';

  let category: CategoryScope.TECHNICAL | CategoryScope.CULTURAL = CategoryScope.TECHNICAL;
  let displayCategory: 'HACKATHON' | 'TECHNICAL' | 'CULTURAL' = 'TECHNICAL';

  if (rawCategory === 'HACKATHON') {
    category = CategoryScope.TECHNICAL;
    displayCategory = 'HACKATHON';
  } else if (rawCategory === 'TECHNICAL') {
    category = CategoryScope.TECHNICAL;
    displayCategory = 'TECHNICAL';
  } else if (rawCategory === 'CULTURAL') {
    category = CategoryScope.CULTURAL;
    displayCategory = 'CULTURAL';
  } else {
    errors.displayCategory = 'Select a documented category: Hackathons, Technical, or Cultural.';
  }

  const rawEventType = typeof body.eventType === 'string' ? body.eventType.trim() : '';
  const eventType =
    displayCategory === 'HACKATHON'
      ? rawEventType && rawEventType.toLowerCase().includes('hackathon')
        ? rawEventType.slice(0, 80)
        : 'Hackathon'
      : rawEventType.slice(0, 80);

  if (!eventType) {
    errors.eventType = 'Event type is required (e.g., Workshop, Seminar, Festival).';
  }

  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (!isNonEmptyString(description, 2000)) {
    errors.description = 'Description is required (max 2000 characters).';
  }

  const rawStart = typeof body.startAt === 'string' ? body.startAt.trim() : '';
  const startDate = rawStart ? new Date(rawStart) : null;
  if (!startDate || Number.isNaN(startDate.getTime())) {
    errors.startAt = 'A valid start date and time is required.';
  }

  const rawEnd = typeof body.endAt === 'string' ? body.endAt.trim() : '';
  let endAtIso: string | null = null;
  if (rawEnd) {
    const endDate = new Date(rawEnd);
    if (Number.isNaN(endDate.getTime())) {
      errors.endAt = 'End date and time must be valid.';
    } else if (startDate && !Number.isNaN(startDate.getTime()) && endDate < startDate) {
      errors.endAt = 'End date and time cannot be earlier than start date and time.';
    } else {
      endAtIso = endDate.toISOString();
    }
  }

  const venue = typeof body.venue === 'string' ? body.venue.trim() : '';
  if (!isNonEmptyString(venue, 200)) {
    errors.venue = 'Event venue is required (kept separate from organising college).';
  }

  const eligibilityText =
    typeof body.eligibilityText === 'string' ? body.eligibilityText.trim() : '';
  if (!isNonEmptyString(eligibilityText, 500)) {
    errors.eligibilityText = 'Eligibility / participation scope is required.';
  }

  const organiserName = typeof body.organiserName === 'string' ? body.organiserName.trim() : '';
  if (!isNonEmptyString(organiserName, 160)) {
    errors.organiserName = 'Organiser name is required.';
  }

  const organiserContact =
    typeof body.organiserContact === 'string' ? body.organiserContact.trim() : '';
  if (!isNonEmptyString(organiserContact, 200)) {
    errors.organiserContact = 'Approved contact details are required.';
  }

  let posterUrl: string | null = null;
  if (body.posterUrl !== undefined && body.posterUrl !== null && body.posterUrl !== '') {
    posterUrl = sanitizePosterPath(body.posterUrl);
    if (!posterUrl) {
      errors.posterUrl = 'Poster must be an uploaded image or a valid HTTPS URL.';
    }
  }

  const lifecycleValues = Object.values(EventStatus) as string[];
  const rawLifecycle =
    typeof body.lifecycleStatus === 'string' ? body.lifecycleStatus.trim().toUpperCase() : 'UPCOMING';
  const lifecycleStatus = lifecycleValues.includes(rawLifecycle)
    ? (rawLifecycle as EventStatus)
    : EventStatus.UPCOMING;

  if (Object.keys(errors).length > 0) {
    throw new ValidationError('Please correct the highlighted event fields.', errors);
  }

  return {
    displayCategory,
    fields: {
      category,
      eventType,
      title,
      description,
      startAt: startDate!.toISOString(),
      endAt: endAtIso,
      venue,
      eligibilityText,
      organiserName,
      organiserContact,
      posterUrl,
      participationInstructions: sanitizeOptionalText(body.participationInstructions, 1500),
      seatInfo: sanitizeOptionalText(body.seatInfo, 200),
      teamSizeRule: sanitizeOptionalText(body.teamSizeRule, 200),
      lifecycleStatus,
    },
  };
}

function computeChangedFields(
  current: EventRecord,
  proposed: EventMutableFields,
): {
  changed: Partial<EventMutableFields>;
  changedKeys: Array<keyof EventMutableFields>;
  isMajorChange: boolean;
} {
  const changed: Partial<EventMutableFields> = {};
  const changedKeys: Array<keyof EventMutableFields> = [];

  for (const key of MAJOR_CHANGE_FIELDS) {
    const prevVal = current[key] ?? null;
    const nextVal = proposed[key] ?? null;
    if (prevVal !== nextVal) {
      (changed as Record<string, unknown>)[key] = nextVal;
      changedKeys.push(key);
    }
  }

  return {
    changed,
    changedKeys,
    isMajorChange: changedKeys.length > 0,
  };
}

function toDisplayCategory(event: Pick<EventRecord, 'category' | 'eventType'>): 'HACKATHON' | 'TECHNICAL' | 'CULTURAL' {
  if (event.category === CategoryScope.CULTURAL) {
    return 'CULTURAL';
  }
  if (event.eventType.trim().toLowerCase().includes('hackathon')) {
    return 'HACKATHON';
  }
  return 'TECHNICAL';
}

function serializeWorkflowEvent(event: EventRecord, collegeNameMap: Map<string, string>) {
  return {
    eventId: event.eventId,
    title: event.title,
    description: event.description,
    category: event.category,
    displayCategory: toDisplayCategory(event),
    eventType: event.eventType,
    hostCollegeId: event.hostCollegeId,
    hostCollegeName: collegeNameMap.get(event.hostCollegeId) ?? event.hostCollegeId,
    startAt: event.startAt,
    endAt: event.endAt,
    venue: event.venue,
    eligibilityText: event.eligibilityText,
    organiserName: event.organiserName,
    organiserContact: event.organiserContact,
    posterUrl: event.posterUrl,
    participationInstructions: event.participationInstructions,
    seatInfo: event.seatInfo,
    teamSizeRule: event.teamSizeRule,
    lifecycleStatus: event.lifecycleStatus,
    publicationStatus: event.publicationStatus,
    lastUpdatedAt: event.lastUpdatedAt,
    isSyntheticSample: event.isSyntheticSample,
    submittedByUserId: event.submittedByUserId ?? null,
    submittedByName: event.submittedByName ?? null,
    submittedAt: event.submittedAt ?? null,
    reviewedByUserId: event.reviewedByUserId ?? null,
    reviewedByName: event.reviewedByName ?? null,
    reviewedAt: event.reviewedAt ?? null,
    reviewNote: event.reviewNote ?? null,
    approvedAt: event.approvedAt ?? null,
    pendingEditProposal: event.pendingEditProposal ?? null,
  };
}

export function createEventWorkflowRouters(
  repositories: RepositoryRegistry,
  dataSourceMode: DataSourceMode,
): EventWorkflowRouters {
  const posterStore = new Map<string, StoredPoster>();

  // 1) Serve verified uploaded poster bytes safely (mounted before /api/v1/events/:eventId)
  const posterReadRouter = Router();
  posterReadRouter.get('/:posterId', (req: Request, res: Response, next: NextFunction) => {
    try {
      const posterId = req.params.posterId;
      if (!isValidId(posterId)) {
        throw new ValidationError('Invalid poster identifier.');
      }
      const stored = posterStore.get(posterId);
      if (!stored) {
        throw new NotFoundError('Event poster not found.');
      }
      res.setHeader('Content-Type', stored.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', 'inline');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.send(stored.bytes);
    } catch (err) {
      next(err);
    }
  });

  // 2) Professor Event Management Router (/api/v1/professor)
  const professorRouter = Router();
  professorRouter.use(requireApprovedProfessor);

  const requireAssignedCollege = (req: Request): string => {
    const principal = req.principal!;
    if (isMainAdmin(principal)) {
      throw new ForbiddenError(
        'Main Admin and Branch Professor/Principal are distinct roles. Use a branch-assigned professor account to create branch events.',
      );
    }
    if (!principal.collegeId) {
      throw new ForbiddenError('Your account is not assigned to a participating KLE branch.');
    }
    return principal.collegeId;
  };

  professorRouter.post(
    '/event-posters',
    (req: Request, res: Response, next: NextFunction) => {
      try {
        requireAssignedCollege(req);
        const body = (req.body ?? {}) as Record<string, unknown>;
        const rawMime = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
        const rawBase64 = typeof body.dataBase64 === 'string' ? body.dataBase64.trim() : '';

        if (!ALLOWED_POSTER_MIME.has(rawMime)) {
          throw new ValidationError('Poster must be a PNG, JPEG, or WEBP image.');
        }
        if (!rawBase64) {
          throw new ValidationError('Poster image content is required.');
        }
        const cleanedBase64 = rawBase64.includes(',') ? rawBase64.split(',').pop()! : rawBase64;
        const bytes = Buffer.from(cleanedBase64, 'base64');

        if (bytes.length === 0 || bytes.length > MAX_POSTER_BYTES) {
          throw new ValidationError('Poster image must be between 1 byte and 500 KB.');
        }

        const detectedMime = detectImageMagicBytes(bytes);
        if (!detectedMime || detectedMime !== rawMime) {
          throw new ValidationError('Uploaded file content does not match the declared image format.');
        }

        const posterId = `poster-${crypto.randomUUID()}`;
        posterStore.set(posterId, { mimeType: detectedMime, bytes });

        sendSuccess(
          req,
          res,
          {
            posterId,
            posterUrl: `/api/v1/events/posters/${posterId}`,
            mimeType: detectedMime,
            sizeBytes: bytes.length,
          },
          dataSourceMode,
          201,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  professorRouter.get('/events', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const assignedCollegeId = requireAssignedCollege(req);
      const [colleges, branchEvents] = await Promise.all([
        repositories.colleges.listActive(),
        repositories.events.listByCollege(assignedCollegeId),
      ]);
      const collegeNameMap = new Map(colleges.map((c) => [c.collegeId, c.shortName]));

      sendSuccess(
        req,
        res,
        {
          assignedCollegeId,
          assignedCollegeName: collegeNameMap.get(assignedCollegeId) ?? assignedCollegeId,
          isPrincipal: getBranchPrincipalCollegeId(req.principal!) !== null,
          events: branchEvents.map((e) => serializeWorkflowEvent(e, collegeNameMap)),
          isSyntheticSample: true,
        },
        dataSourceMode,
      );
    } catch (err) {
      next(err);
    }
  });

  professorRouter.get(
    '/events/:eventId',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const assignedCollegeId = requireAssignedCollege(req);
        const eventId = req.params.eventId;
        if (!isValidId(eventId)) {
          throw new ValidationError('Invalid event identifier.');
        }
        const existing = await repositories.events.findById(eventId);
        if (!existing) {
          throw new NotFoundError('Event not found.');
        }
        if (existing.hostCollegeId !== assignedCollegeId) {
          throw new ForbiddenError('You can only access events belonging to your assigned branch.');
        }
        const colleges = await repositories.colleges.listActive();
        const collegeNameMap = new Map(colleges.map((c) => [c.collegeId, c.shortName]));
        sendSuccess(
          req,
          res,
          { event: serializeWorkflowEvent(existing, collegeNameMap) },
          dataSourceMode,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  professorRouter.post('/events', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const principal = req.principal!;
      const assignedCollegeId = requireAssignedCollege(req);
      const body = (req.body ?? {}) as Record<string, unknown>;

      // Strict backend branch enforcement: reject attempts to spoof another branch
      if (
        typeof body.hostCollegeId === 'string' &&
        body.hostCollegeId.trim() &&
        body.hostCollegeId.trim() !== assignedCollegeId
      ) {
        throw new ForbiddenError(
          'Professors can only create events for their assigned branch.',
        );
      }

      const { fields } = validateAndParseEventPayload(body);
      const submitForApproval = body.submitForApproval === true;
      const now = new Date().toISOString();

      const newEvent: EventRecord = {
        eventId: `evt-${crypto.randomUUID().slice(0, 12)}`,
        hostCollegeId: assignedCollegeId,
        ...fields,
        publicationStatus: submitForApproval ? ContentStatus.SUBMITTED : ContentStatus.DRAFT,
        priority: AnnouncementPriority.GENERAL,
        sourceType: 'MANUAL',
        lastUpdatedAt: now,
        isSyntheticSample: true,
        submittedByUserId: principal.userId,
        submittedByName: principal.displayName,
        submittedAt: submitForApproval ? now : null,
        reviewedByUserId: null,
        reviewedByName: null,
        reviewedAt: null,
        reviewNote: null,
        approvedAt: null,
        pendingEditProposal: null,
      };

      const created = await repositories.events.createEvent(newEvent);
      await repositories.auditLogs.append({
        actorUserId: principal.userId,
        actorRole: UserRole.TEACHER,
        action: submitForApproval ? 'SUBMIT_EVENT' : 'SAVE_EVENT_DRAFT',
        entityType: 'EVENT',
        entityId: created.eventId,
        summary: `${submitForApproval ? 'Submitted' : 'Saved draft'} event "${created.title}" for branch ${assignedCollegeId}.`,
      });

      const colleges = await repositories.colleges.listActive();
      const collegeNameMap = new Map(colleges.map((c) => [c.collegeId, c.shortName]));

      sendSuccess(
        req,
        res,
        { event: serializeWorkflowEvent(created, collegeNameMap) },
        dataSourceMode,
        201,
      );
    } catch (err) {
      next(err);
    }
  });

  professorRouter.patch(
    '/events/:eventId',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const principal = req.principal!;
        const assignedCollegeId = requireAssignedCollege(req);
        const eventId = req.params.eventId;
        if (!isValidId(eventId)) {
          throw new ValidationError('Invalid event identifier.');
        }

        const existing = await repositories.events.findById(eventId);
        if (!existing) {
          throw new NotFoundError('Event not found.');
        }
        if (existing.hostCollegeId !== assignedCollegeId) {
          throw new ForbiddenError('You can only edit events belonging to your assigned branch.');
        }
        if (existing.publicationStatus === ContentStatus.PUBLISHED) {
          throw new ConflictError(
            'Published events require Principal approval for major changes. Use the propose-edit workflow instead.',
          );
        }

        const editableStatuses: ContentStatus[] = [
          ContentStatus.DRAFT,
          ContentStatus.SUBMITTED,
          ContentStatus.NEEDS_CORRECTION,
          ContentStatus.REJECTED,
        ];
        if (!editableStatuses.includes(existing.publicationStatus)) {
          throw new ConflictError(`Events in status ${existing.publicationStatus} cannot be edited.`);
        }

        const body = (req.body ?? {}) as Record<string, unknown>;
        if (
          typeof body.hostCollegeId === 'string' &&
          body.hostCollegeId.trim() &&
          body.hostCollegeId.trim() !== assignedCollegeId
        ) {
          throw new ForbiddenError('Organising branch cannot be changed to another branch.');
        }

        const { fields } = validateAndParseEventPayload(body);
        const submitForApproval = body.submitForApproval === true;
        const now = new Date().toISOString();

        // While awaiting approval, edits remain SUBMITTED. Rejected/needs-correction events resubmit to SUBMITTED when requested.
        let nextStatus = existing.publicationStatus;
        if (submitForApproval) {
          nextStatus = ContentStatus.SUBMITTED;
        } else if (existing.publicationStatus === ContentStatus.SUBMITTED) {
          nextStatus = ContentStatus.SUBMITTED;
        }

        const updated = await repositories.events.updateEvent(eventId, (current) => ({
          ...current,
          ...fields,
          publicationStatus: nextStatus,
          lastUpdatedAt: now,
          submittedAt: nextStatus === ContentStatus.SUBMITTED ? now : (current.submittedAt ?? null),
          submittedByUserId: current.submittedByUserId ?? principal.userId,
          submittedByName: current.submittedByName ?? principal.displayName,
        }));

        await repositories.auditLogs.append({
          actorUserId: principal.userId,
          actorRole: UserRole.TEACHER,
          action:
            submitForApproval && existing.publicationStatus !== ContentStatus.DRAFT
              ? 'RESUBMIT_EVENT'
              : 'UPDATE_EVENT',
          entityType: 'EVENT',
          entityId: eventId,
          summary: `Updated event "${updated!.title}" (status: ${nextStatus}).`,
        });

        const colleges = await repositories.colleges.listActive();
        const collegeNameMap = new Map(colleges.map((c) => [c.collegeId, c.shortName]));
        sendSuccess(
          req,
          res,
          { event: serializeWorkflowEvent(updated!, collegeNameMap) },
          dataSourceMode,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  // Proposed edits to already-published events — live version remains untouched until Principal approves!
  professorRouter.post(
    '/events/:eventId/propose-edit',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const principal = req.principal!;
        const assignedCollegeId = requireAssignedCollege(req);
        const eventId = req.params.eventId;
        if (!isValidId(eventId)) {
          throw new ValidationError('Invalid event identifier.');
        }

        const existing = await repositories.events.findById(eventId);
        if (!existing) {
          throw new NotFoundError('Event not found.');
        }
        if (existing.hostCollegeId !== assignedCollegeId) {
          throw new ForbiddenError('You can only propose edits for events in your assigned branch.');
        }
        if (existing.publicationStatus !== ContentStatus.PUBLISHED) {
          throw new ConflictError(
            'Edit proposals apply only to published events. Edit unpublished events directly.',
          );
        }

        const body = (req.body ?? {}) as Record<string, unknown>;
        if (
          typeof body.hostCollegeId === 'string' &&
          body.hostCollegeId.trim() &&
          body.hostCollegeId.trim() !== assignedCollegeId
        ) {
          throw new ForbiddenError('Organising branch cannot be changed to another branch.');
        }

        const { fields } = validateAndParseEventPayload(body);
        const { changed, changedKeys, isMajorChange } = computeChangedFields(existing, fields);
        if (!isMajorChange) {
          throw new ValidationError('No changes were detected compared to the published version.');
        }

        const changeSummary =
          typeof body.changeSummary === 'string' && body.changeSummary.trim().length > 0
            ? body.changeSummary.trim().slice(0, 400)
            : `Updated fields: ${changedKeys.join(', ')}`;

        const now = new Date().toISOString();
        const proposal: EventEditProposalRecord = {
          proposalId: `prop-${crypto.randomUUID().slice(0, 12)}`,
          eventId,
          proposedByUserId: principal.userId,
          proposedByName: principal.displayName,
          proposedChanges: changed,
          changeSummary,
          isMajorChange: true,
          status: ContentStatus.SUBMITTED,
          submittedAt: now,
          reviewedByUserId: null,
          reviewedByName: null,
          reviewedAt: null,
          reviewNote: null,
        };

        const updated = await repositories.events.updateEvent(eventId, (current) => ({
          ...current,
          // Live published fields are intentionally NOT modified here.
          pendingEditProposal: proposal,
        }));

        await repositories.auditLogs.append({
          actorUserId: principal.userId,
          actorRole: UserRole.TEACHER,
          action: 'PROPOSE_EVENT_EDIT',
          entityType: 'EVENT',
          entityId: eventId,
          summary: `Submitted major edit proposal (${changedKeys.join(', ')}) for published event "${existing.title}".`,
        });

        const colleges = await repositories.colleges.listActive();
        const collegeNameMap = new Map(colleges.map((c) => [c.collegeId, c.shortName]));
        sendSuccess(
          req,
          res,
          {
            event: serializeWorkflowEvent(updated!, collegeNameMap),
            proposal,
            message:
              'Major changes submitted for Principal approval. The currently approved published version remains live until reviewed.',
          },
          dataSourceMode,
          201,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  // 3) Principal Event Approval Router (/api/v1/principal) — Principal ONLY, NEVER Main Admin
  const principalRouter = Router();
  principalRouter.use(requireBranchPrincipalOnly);

  principalRouter.get(
    '/event-submissions',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const principalCollegeId = getBranchPrincipalCollegeId(req.principal!)!;
        const [colleges, branchEvents] = await Promise.all([
          repositories.colleges.listActive(),
          repositories.events.listByCollege(principalCollegeId),
        ]);
        const collegeNameMap = new Map(colleges.map((c) => [c.collegeId, c.shortName]));

        // Exclude private unsubmitted drafts; show awaiting approval, reviewed, and published-with-proposal records
        const submissions = branchEvents.filter(
          (item) =>
            item.publicationStatus !== ContentStatus.DRAFT || item.pendingEditProposal !== null,
        );

        sendSuccess(
          req,
          res,
          {
            branchCollegeId: principalCollegeId,
            branchCollegeName: collegeNameMap.get(principalCollegeId) ?? principalCollegeId,
            events: submissions.map((e) => serializeWorkflowEvent(e, collegeNameMap)),
          },
          dataSourceMode,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  principalRouter.post(
    '/events/:eventId/review',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const principal = req.principal!;
        const eventId = req.params.eventId;
        if (!isValidId(eventId)) {
          throw new ValidationError('Invalid event identifier.');
        }

        const body = (req.body ?? {}) as Record<string, unknown>;
        const decision = body.decision;
        const reviewNote = typeof body.reviewNote === 'string' ? body.reviewNote.trim() : '';

        if (decision !== 'APPROVE' && decision !== 'REJECT' && decision !== 'NEEDS_CORRECTION') {
          throw new ValidationError('Decision must be APPROVE, REJECT, or NEEDS_CORRECTION.');
        }
        if ((decision === 'REJECT' || decision === 'NEEDS_CORRECTION') && !reviewNote) {
          throw new ValidationError('Please provide guidance notes explaining the rejection or required corrections.', {
            reviewNote: 'Guidance note is required for rejection or correction requests.',
          });
        }

        const existing = await repositories.events.findById(eventId);
        if (!existing) {
          throw new NotFoundError('Event submission not found.');
        }
        if (existing.submittedByUserId && existing.submittedByUserId === principal.userId) {
          throw new ForbiddenError('Self-approval is not allowed. You cannot approve your own event.');
        }
        if (!canPrincipalReviewEvent(principal, existing.hostCollegeId, existing.submittedByUserId ?? null)) {
          throw new ForbiddenError(
            'Principals may only review event submissions belonging to their own branch.',
          );
        }
        if (existing.publicationStatus !== ContentStatus.SUBMITTED) {
          throw new ConflictError(
            `Only events awaiting approval (SUBMITTED) can be reviewed here. Current status: ${existing.publicationStatus}.`,
          );
        }

        const now = new Date().toISOString();
        const nextStatus =
          decision === 'APPROVE'
            ? ContentStatus.PUBLISHED
            : decision === 'REJECT'
              ? ContentStatus.REJECTED
              : ContentStatus.NEEDS_CORRECTION;

        const updated = await repositories.events.updateEvent(eventId, (current) => ({
          ...current,
          publicationStatus: nextStatus,
          reviewedByUserId: principal.userId,
          reviewedByName: principal.displayName,
          reviewedAt: now,
          reviewNote: reviewNote || null,
          approvedAt: decision === 'APPROVE' ? now : (current.approvedAt ?? null),
          lastUpdatedAt: now,
        }));

        const colleges = await repositories.colleges.listActive();
        const collegeNameMap = new Map(colleges.map((c) => [c.collegeId, c.shortName]));
        const organisingCollegeName =
          collegeNameMap.get(existing.hostCollegeId) ?? existing.hostCollegeId;

        if (existing.submittedByUserId) {
          const decisionText =
            decision === 'APPROVE'
              ? 'approved and published across KLE Connect'
              : decision === 'REJECT'
                ? 'rejected'
                : 'returned for corrections';
          await repositories.notifications.append({
            recipientUserId: existing.submittedByUserId,
            title: `Event ${decision === 'APPROVE' ? 'approved' : decision === 'REJECT' ? 'rejected' : 'needs correction'}: ${existing.title}`,
            message: `Your event "${existing.title}" (${organisingCollegeName}) was ${decisionText} by ${principal.displayName}.${reviewNote ? ` Guidance: ${reviewNote}` : ''}`,
            eventId: existing.eventId,
            decision,
            category: 'EVENT_DECISION',
            organisingCollegeName,
            dedupeKey: `event-decision:${existing.eventId}:${decision}:${existing.submittedAt ?? now}`,
          });
        }

        // Stage 12: Notify active students across ALL KLE branches when a new event is approved.
        if (decision === 'APPROVE') {
          const accounts = await repositories.identity.listAccounts();
          const activeStudents = accounts.filter(
            (account) =>
              account.accountStatus === AccountStatus.ACTIVE &&
              account.roles.some((r) => r.role === UserRole.STUDENT),
          );
          await Promise.all(
            activeStudents.map((student) =>
              repositories.notifications.append({
                recipientUserId: student.userId,
                title: `New approved event: ${existing.title}`,
                message: `${existing.title} organised by ${organisingCollegeName} is now approved and open to view across KLE Connect.`,
                eventId: existing.eventId,
                decision: 'INFO',
                category: 'EVENT_APPROVED',
                organisingCollegeName,
                dedupeKey: `event-approved:${existing.eventId}`,
              }),
            ),
          );
        }

        await repositories.auditLogs.append({
          actorUserId: principal.userId,
          actorRole: UserRole.TEACHER,
          action: `PRINCIPAL_EVENT_${decision}`,
          entityType: 'EVENT',
          entityId: eventId,
          summary: `${decision} applied to event "${existing.title}" (${existing.hostCollegeId}) by ${principal.displayName}.`,
        });
        sendSuccess(
          req,
          res,
          { event: serializeWorkflowEvent(updated!, collegeNameMap) },
          dataSourceMode,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  // Principal reviews a proposed major edit to an already-published event.
  // If rejected or returned for correction, the live published version is preserved untouched.
  principalRouter.post(
    '/events/:eventId/proposals/review',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const principal = req.principal!;
        const eventId = req.params.eventId;
        if (!isValidId(eventId)) {
          throw new ValidationError('Invalid event identifier.');
        }

        const body = (req.body ?? {}) as Record<string, unknown>;
        const decision = body.decision;
        const reviewNote = typeof body.reviewNote === 'string' ? body.reviewNote.trim() : '';

        if (decision !== 'APPROVE' && decision !== 'REJECT' && decision !== 'NEEDS_CORRECTION') {
          throw new ValidationError('Decision must be APPROVE, REJECT, or NEEDS_CORRECTION.');
        }
        if ((decision === 'REJECT' || decision === 'NEEDS_CORRECTION') && !reviewNote) {
          throw new ValidationError('Please provide guidance notes explaining the rejection or required corrections.', {
            reviewNote: 'Guidance note is required for rejection or correction requests.',
          });
        }

        const existing = await repositories.events.findById(eventId);
        if (!existing || !existing.pendingEditProposal) {
          throw new NotFoundError('Pending edit proposal not found for this event.');
        }
        const proposal = existing.pendingEditProposal;
        if (proposal.proposedByUserId === principal.userId) {
          throw new ForbiddenError('Self-approval is not allowed. You cannot approve your own edit proposal.');
        }
        if (!canPrincipalReviewEvent(principal, existing.hostCollegeId, proposal.proposedByUserId)) {
          throw new ForbiddenError(
            'Principals may only review edit proposals belonging to their own branch.',
          );
        }
        if (proposal.status !== ContentStatus.SUBMITTED) {
          throw new ConflictError(`This edit proposal has already been reviewed (${proposal.status}).`);
        }

        const now = new Date().toISOString();
        const nextProposalStatus =
          decision === 'APPROVE'
            ? ContentStatus.APPROVED
            : decision === 'REJECT'
              ? ContentStatus.REJECTED
              : ContentStatus.NEEDS_CORRECTION;

        const updatedProposal: EventEditProposalRecord = {
          ...proposal,
          status: nextProposalStatus,
          reviewedByUserId: principal.userId,
          reviewedByName: principal.displayName,
          reviewedAt: now,
          reviewNote: reviewNote || null,
        };

        const updated = await repositories.events.updateEvent(eventId, (current) => {
          if (decision === 'APPROVE') {
            return {
              ...current,
              ...proposal.proposedChanges,
              publicationStatus: ContentStatus.PUBLISHED,
              lastUpdatedAt: now,
              reviewedByUserId: principal.userId,
              reviewedByName: principal.displayName,
              reviewedAt: now,
              approvedAt: now,
              pendingEditProposal: updatedProposal,
            };
          }
          // CRITICAL STAGE 7 RULE: preserve previously approved published version untouched!
          return {
            ...current,
            pendingEditProposal: updatedProposal,
          };
        });

        const collegesForProposal = await repositories.colleges.listActive();
        const proposalCollegeNameMap = new Map(
          collegesForProposal.map((c) => [c.collegeId, c.shortName]),
        );
        const proposalOrgName =
          proposalCollegeNameMap.get(existing.hostCollegeId) ?? existing.hostCollegeId;

        await repositories.notifications.append({
          recipientUserId: proposal.proposedByUserId,
          title: `Edit proposal ${decision === 'APPROVE' ? 'approved' : decision === 'REJECT' ? 'rejected' : 'needs correction'}: ${existing.title}`,
          message: `Your proposed update to "${existing.title}" (${proposalOrgName}) was ${
            decision === 'APPROVE'
              ? 'approved and applied to the published event'
              : decision === 'REJECT'
                ? 'rejected; the previously approved version remains live'
                : 'returned for corrections; the previously approved version remains live'
          } by ${principal.displayName}.${reviewNote ? ` Guidance: ${reviewNote}` : ''}`,
          eventId: existing.eventId,
          decision,
          category: 'EVENT_DECISION',
          organisingCollegeName: proposalOrgName,
          dedupeKey: `proposal-decision:${proposal.proposalId}:${decision}`,
        });

        await repositories.auditLogs.append({
          actorUserId: principal.userId,
          actorRole: UserRole.TEACHER,
          action: `PRINCIPAL_PROPOSAL_${decision}`,
          entityType: 'EVENT_PROPOSAL',
          entityId: proposal.proposalId,
          summary: `${decision} applied to edit proposal on "${existing.title}" by ${principal.displayName}.`,
        });

        const colleges = await repositories.colleges.listActive();
        const collegeNameMap = new Map(colleges.map((c) => [c.collegeId, c.shortName]));
        sendSuccess(
          req,
          res,
          { event: serializeWorkflowEvent(updated!, collegeNameMap) },
          dataSourceMode,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  // 4) Authenticated user's notifications (strictly scoped to req.principal.userId)
  const notificationsRouter = Router();
  notificationsRouter.get('/', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const notifications = await repositories.notifications.listForUser(req.principal!.userId);
      const unreadCount = notifications.filter((n) => !n.isRead).length;
      sendSuccess(
        req,
        res,
        {
          notifications,
          unreadCount,
          deliveryMode: 'MOCK_IN_APP',
          isSyntheticSample: true,
        },
        dataSourceMode,
      );
    } catch (err) {
      next(err);
    }
  });

  notificationsRouter.post(
    '/read-all',
    requireAuth,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const updatedCount = await repositories.notifications.markAllRead(req.principal!.userId);
        sendSuccess(req, res, { updatedCount }, dataSourceMode);
      } catch (err) {
        next(err);
      }
    },
  );

  notificationsRouter.patch(
    '/:notificationId/read',
    requireAuth,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const notificationId = req.params.notificationId;
        if (!isValidId(notificationId)) {
          throw new ValidationError('Invalid notification identifier.');
        }
        const updated = await repositories.notifications.markRead(
          req.principal!.userId,
          notificationId,
        );
        if (!updated) {
          throw new NotFoundError('Notification not found.');
        }
        sendSuccess(req, res, { notification: updated }, dataSourceMode);
      } catch (err) {
        next(err);
      }
    },
  );

  return { posterReadRouter, professorRouter, principalRouter, notificationsRouter };
}
