/**
 * Placements Information & Placement Officer Management Router (Stage 10 — Mock Repository Only).
 *
 * Implements:
 * - GET   /api/v1/placements                         (published drives + authorised outcomes; company search & branch filter)
 * - GET   /api/v1/placements/:driveId                (single published drive details with 4 hiring stages & authorised outcomes)
 * - GET   /api/v1/placements/manage/overview         (Placement Officer / SUPER_ADMIN management view)
 * - POST  /api/v1/placements/manage/drives           (create placement drive — branch-scoped unless SUPER_ADMIN)
 * - PATCH /api/v1/placements/manage/drives/:driveId  (edit placement drive — branch-scoped unless SUPER_ADMIN)
 * - POST  /api/v1/placements/manage/outcomes         (create placement result with strict consent/authorisation checks)
 * - PATCH /api/v1/placements/manage/outcomes/:outcomeId (update placement result with strict consent/authorisation checks)
 *
 * Privacy & Scope Enforcements:
 * - Separate from event categories (never queried from or mixed into /api/v1/events).
 * - Public/student outcome reads return ONLY:
 *     (a) ANONYMISED aggregate outcomes, OR
 *     (b) APPROVED_NAMED outcomes ONLY when collegeAuthorised === true AND studentConsentGiven === true,
 *         limited strictly to studentDisplayName, studentBranch, studentCourse, and companyName.
 * - Rejects forbidden private student-record fields (marks, marksheets, cgpa, phone, email, homeAddress, documents).
 * - Zero job application submission or recruitment automation endpoints.
 */

import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type {
  PlacementDriveRecord,
  PlacementOutcomeRecord,
  PlacementStageRecord,
  RepositoryRegistry,
} from '../../repositories/interfaces.ts';
import { sendSuccess } from '../../shared/api-response.ts';
import { isMainAdmin, requireAuth } from '../../shared/auth.ts';
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../shared/errors.ts';
import {
  AccountStatus,
  ContentStatus,
  DataSourceMode,
  EventStatus,
  OutcomeDisclosureStatus,
  PlacementStageType,
  UserRole,
} from '../../shared/types.ts';
import { isValidId } from '../../shared/validation.ts';

const FORBIDDEN_PRIVATE_KEYS = new Set([
  'marks',
  'marksheet',
  'marksheets',
  'cgpa',
  'gpa',
  'percentage',
  'phone',
  'phonenumber',
  'mobile',
  'email',
  'studentemail',
  'address',
  'homeaddress',
  'document',
  'documents',
  'resume',
  'aadhaar',
  'pan',
  'rollnumber',
]);

const ALLOWED_READ_ROLES: readonly UserRole[] = [
  UserRole.STUDENT,
  UserRole.TEACHER,
  UserRole.CLUB_REPRESENTATIVE,
  UserRole.PLACEMENT_REPRESENTATIVE,
  UserRole.SUPER_ADMIN,
];

function sanitizeText(raw: string, maxLength: number): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function assertNoPrivateFields(body: Record<string, unknown>): void {
  const forbiddenFound = Object.keys(body).filter((key) =>
    FORBIDDEN_PRIVATE_KEYS.has(key.toLowerCase()),
  );
  if (forbiddenFound.length > 0) {
    throw new ValidationError(
      'Marks, marksheets, personal contact details, home addresses, and private student documents are not permitted in placement records.',
      {
        privacy: `Remove disallowed field(s): ${forbiddenFound.join(', ')}.`,
      },
    );
  }
}

function requireActiveKleMember(req: Request, _res: Response, next: NextFunction): void {
  const principal = req.principal;
  if (!principal) {
    next(new ForbiddenError('Authentication is required to view placement information.'));
    return;
  }
  if (principal.accountStatus !== AccountStatus.ACTIVE) {
    next(new ForbiddenError('Your account must be active to view placement information.'));
    return;
  }
  const allowed = principal.roles.some((a) => ALLOWED_READ_ROLES.includes(a.role));
  if (!allowed) {
    next(new ForbiddenError('Insufficient permissions to view placement information.'));
    return;
  }
  next();
}

function getPlacementOfficerCollegeScope(
  principal: NonNullable<Request['principal']>,
): { isAdmin: boolean; collegeId: string | null } | null {
  if (principal.accountStatus !== AccountStatus.ACTIVE) {
    return null;
  }
  if (isMainAdmin(principal)) {
    return { isAdmin: true, collegeId: null };
  }
  const assignment = principal.roles.find(
    (item) =>
      item.role === UserRole.TEACHER || item.role === UserRole.PLACEMENT_REPRESENTATIVE,
  );
  if (!assignment) {
    return null;
  }
  return {
    isAdmin: false,
    collegeId: assignment.collegeId ?? principal.collegeId ?? 'sample-college-a',
  };
}

function requirePlacementOfficer(req: Request, _res: Response, next: NextFunction): void {
  const principal = req.principal;
  if (!principal) {
    next(new ForbiddenError('Authentication is required.'));
    return;
  }
  const scope = getPlacementOfficerCollegeScope(principal);
  if (!scope || (!scope.isAdmin && !scope.collegeId)) {
    next(
      new ForbiddenError(
        'Only an authorised Placement Officer or Main Admin may manage placement drives and results.',
      ),
    );
    return;
  }
  next();
}

function isOutcomeAuthorisedForPublic(outcome: PlacementOutcomeRecord): boolean {
  if (outcome.disclosureStatus === OutcomeDisclosureStatus.ANONYMISED) {
    return true;
  }
  return (
    outcome.disclosureStatus === OutcomeDisclosureStatus.APPROVED_NAMED &&
    outcome.collegeAuthorised === true &&
    outcome.studentConsentGiven === true &&
    Boolean(outcome.studentDisplayName?.trim())
  );
}

function formatPublicOutcome(
  outcome: PlacementOutcomeRecord,
  collegeNames: Map<string, string>,
) {
  const isNamed =
    outcome.disclosureStatus === OutcomeDisclosureStatus.APPROVED_NAMED &&
    outcome.collegeAuthorised === true &&
    outcome.studentConsentGiven === true;

  return {
    outcomeId: outcome.outcomeId,
    driveId: outcome.driveId,
    companyName: outcome.companyName,
    collegeId: outcome.collegeId,
    collegeName: collegeNames.get(outcome.collegeId) ?? outcome.collegeId,
    roleTitle: outcome.roleTitle,
    outcomeType: outcome.outcomeType,
    batchYear: outcome.batchYear,
    aggregateCount: outcome.aggregateCount,
    disclosureStatus: outcome.disclosureStatus,
    // Named details emitted ONLY when collegeAuthorised AND studentConsentGiven are both true.
    studentDisplayName: isNamed ? outcome.studentDisplayName ?? null : null,
    studentBranch: isNamed ? outcome.studentBranch ?? null : null,
    studentCourse: isNamed ? outcome.studentCourse ?? null : null,
    isSyntheticSample: outcome.isSyntheticSample,
  };
}

function formatDriveDto(
  drive: PlacementDriveRecord,
  collegeNames: Map<string, string>,
  collegeOfficialNames: Map<string, string>,
) {
  return {
    driveId: drive.driveId,
    companyName: drive.companyName,
    hostCollegeId: drive.hostCollegeId,
    hostCollegeName: collegeNames.get(drive.hostCollegeId) ?? drive.hostCollegeId,
    hostCollegeOfficialName:
      collegeOfficialNames.get(drive.hostCollegeId) ?? drive.hostCollegeId,
    driveTitle: drive.driveTitle,
    roleTitle: drive.roleTitle,
    roleDescription: drive.roleDescription,
    workLocation: drive.workLocation,
    employmentType: drive.employmentType,
    compensationDetails: drive.compensationDetails,
    workCultureDetails: drive.workCultureDetails,
    eligibilityDetails: drive.eligibilityDetails,
    driveStatus: drive.driveStatus,
    publicationStatus: drive.publicationStatus,
    stages: drive.stages
      .slice()
      .sort((a, b) => a.stageOrder - b.stageOrder)
      .map((s) => ({
        stageId: s.stageId,
        stageOrder: s.stageOrder,
        stageType: s.stageType,
        stageName: s.stageName,
        description: s.description,
        isConfirmed: s.isConfirmed,
      })),
    lastUpdatedAt: drive.lastUpdatedAt,
    isSyntheticSample: drive.isSyntheticSample,
  };
}

function buildFourStages(
  driveId: string,
  body: Record<string, unknown>,
  existing?: PlacementStageRecord[],
): PlacementStageRecord[] {
  const byType = new Map((existing ?? []).map((s) => [s.stageType, s]));
  const readText = (key: string, fallbackType: PlacementStageType, defaultText: string) => {
    const raw = body[key];
    if (typeof raw === 'string') {
      const cleaned = sanitizeText(raw, 600);
      if (cleaned) return cleaned;
    }
    return byType.get(fallbackType)?.description ?? defaultText;
  };

  return [
    {
      stageId: byType.get(PlacementStageType.PRE_PLACEMENT)?.stageId ?? `${driveId}-s1`,
      driveId,
      stageOrder: 1,
      stageType: PlacementStageType.PRE_PLACEMENT,
      stageName: 'Pre-placement overview',
      description: readText(
        'prePlacementDetails',
        PlacementStageType.PRE_PLACEMENT,
        'Details pending official placement cell update.',
      ),
      isConfirmed:
        Boolean(body.prePlacementDetails) ||
        Boolean(byType.get(PlacementStageType.PRE_PLACEMENT)?.isConfirmed),
    },
    {
      stageId: byType.get(PlacementStageType.SCREENING_ASSESSMENT)?.stageId ?? `${driveId}-s2`,
      driveId,
      stageOrder: 2,
      stageType: PlacementStageType.SCREENING_ASSESSMENT,
      stageName: 'Screening process',
      description: readText(
        'screeningDetails',
        PlacementStageType.SCREENING_ASSESSMENT,
        'Screening details pending official update.',
      ),
      isConfirmed:
        Boolean(body.screeningDetails) ||
        Boolean(byType.get(PlacementStageType.SCREENING_ASSESSMENT)?.isConfirmed),
    },
    {
      stageId: byType.get(PlacementStageType.INTERVIEW)?.stageId ?? `${driveId}-s3`,
      driveId,
      stageOrder: 3,
      stageType: PlacementStageType.INTERVIEW,
      stageName: 'Interview stages',
      description: readText(
        'interviewDetails',
        PlacementStageType.INTERVIEW,
        'Interview stage details pending official update.',
      ),
      isConfirmed:
        Boolean(body.interviewDetails) ||
        Boolean(byType.get(PlacementStageType.INTERVIEW)?.isConfirmed),
    },
    {
      stageId: byType.get(PlacementStageType.OFFER_OUTCOME)?.stageId ?? `${driveId}-s4`,
      driveId,
      stageOrder: 4,
      stageType: PlacementStageType.OFFER_OUTCOME,
      stageName: 'Offers / results',
      description: readText(
        'offerDetails',
        PlacementStageType.OFFER_OUTCOME,
        'Authorised offers and results published after verification.',
      ),
      isConfirmed:
        Boolean(body.offerDetails) ||
        Boolean(byType.get(PlacementStageType.OFFER_OUTCOME)?.isConfirmed),
    },
  ];
}

async function notifyStudentsForPlacement(
  repositories: RepositoryRegistry,
  input: {
    collegeId: string;
    driveId: string | null;
    title: string;
    message: string;
    dedupeKey: string;
  },
): Promise<void> {
  const [colleges, accounts] = await Promise.all([
    repositories.colleges.listAll(),
    repositories.identity.listAccounts(),
  ]);
  const branchName =
    colleges.find((c) => c.collegeId === input.collegeId)?.shortName ?? input.collegeId;
  const relevantStudents = accounts.filter(
    (account) =>
      account.accountStatus === AccountStatus.ACTIVE &&
      account.roles.some((r) => r.role === UserRole.STUDENT) &&
      (account.collegeId === null || account.collegeId === input.collegeId),
  );
  await Promise.all(
    relevantStudents.map((student) =>
      repositories.notifications.append({
        recipientUserId: student.userId,
        title: input.title,
        message: input.message,
        eventId: null,
        driveId: input.driveId,
        organisingCollegeName: branchName,
        decision: 'INFO',
        category: 'PLACEMENT_UPDATE',
        dedupeKey: input.dedupeKey,
      }),
    ),
  );
}

export function createPlacementsRouter(
  repositories: RepositoryRegistry,
  dataSourceMode: DataSourceMode,
): Router {
  const router = Router();

  // Placement Officer Management Overview (MUST be registered before /:driveId)
  router.get(
    '/manage/overview',
    requireAuth,
    requirePlacementOfficer,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const scope = getPlacementOfficerCollegeScope(req.principal!)!;
        const [colleges, allDrives, allOutcomes] = await Promise.all([
          repositories.colleges.listActive(),
          repositories.placements.listAllDrives(),
          repositories.placements.listAllOutcomes(),
        ]);

        const collegeNames = new Map(colleges.map((c) => [c.collegeId, c.shortName]));
        const collegeOfficialNames = new Map(colleges.map((c) => [c.collegeId, c.officialName]));

        const drives = scope.isAdmin
          ? allDrives
          : allDrives.filter((d) => d.hostCollegeId === scope.collegeId);
        const outcomes = scope.isAdmin
          ? allOutcomes
          : allOutcomes.filter((o) => o.collegeId === scope.collegeId);

        sendSuccess(
          req,
          res,
          {
            isMainAdmin: scope.isAdmin,
            assignedCollegeId: scope.collegeId,
            assignedCollegeName: scope.collegeId
              ? collegeOfficialNames.get(scope.collegeId) ?? scope.collegeId
              : 'All KLE Branches',
            colleges: colleges.map((c) => ({
              collegeId: c.collegeId,
              shortName: c.shortName,
              officialName: c.officialName,
            })),
            drives: drives.map((d) => formatDriveDto(d, collegeNames, collegeOfficialNames)),
            outcomes: outcomes.map((o) => ({
              ...o,
              collegeName: collegeNames.get(o.collegeId) ?? o.collegeId,
            })),
            isSyntheticSample: true,
          },
          dataSourceMode,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  // Create placement drive (Placement Officer or Main Admin)
  router.post(
    '/manage/drives',
    requireAuth,
    requirePlacementOfficer,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const principal = req.principal!;
        const scope = getPlacementOfficerCollegeScope(principal)!;
        const body = (req.body ?? {}) as Record<string, unknown>;
        assertNoPrivateFields(body);

        const errors: Record<string, string> = {};
        const companyName =
          typeof body.companyName === 'string' ? sanitizeText(body.companyName, 120) : '';
        if (companyName.length < 2) errors.companyName = 'Company name is required.';

        const roleTitle =
          typeof body.roleTitle === 'string' ? sanitizeText(body.roleTitle, 120) : '';
        if (roleTitle.length < 2) errors.roleTitle = 'Job role is required.';

        const driveTitle =
          typeof body.driveTitle === 'string' && sanitizeText(body.driveTitle, 160)
            ? sanitizeText(body.driveTitle, 160)
            : `${companyName} — ${roleTitle}`;

        const roleDescription =
          typeof body.roleDescription === 'string'
            ? sanitizeText(body.roleDescription, 1000)
            : '';
        if (roleDescription.length < 5) {
          errors.roleDescription = 'Provide a short role description (minimum 5 characters).';
        }

        let hostCollegeId = scope.collegeId ?? '';
        if (scope.isAdmin && typeof body.hostCollegeId === 'string' && body.hostCollegeId.trim()) {
          if (!isValidId(body.hostCollegeId.trim())) {
            errors.hostCollegeId = 'Select a valid branch.';
          } else {
            hostCollegeId = body.hostCollegeId.trim();
          }
        } else if (
          !scope.isAdmin &&
          typeof body.hostCollegeId === 'string' &&
          body.hostCollegeId.trim() !== '' &&
          body.hostCollegeId.trim() !== scope.collegeId
        ) {
          throw new ForbiddenError('Placement Officers may only add drives for their assigned branch.');
        }

        if (!hostCollegeId) {
          errors.hostCollegeId = 'Select a branch for this placement drive.';
        }

        if (Object.keys(errors).length > 0) {
          throw new ValidationError('Please correct the highlighted placement drive fields.', errors);
        }

        const driveId = `drive-${crypto.randomUUID()}`;
        const rawStatus =
          typeof body.driveStatus === 'string' ? body.driveStatus.trim().toUpperCase() : 'UPCOMING';
        const driveStatus = Object.values(EventStatus).includes(rawStatus as EventStatus)
          ? (rawStatus as EventStatus)
          : EventStatus.UPCOMING;

        const publicationStatus =
          typeof body.publicationStatus === 'string' &&
          body.publicationStatus.trim().toUpperCase() === ContentStatus.DRAFT
            ? ContentStatus.DRAFT
            : ContentStatus.PUBLISHED;

        const record: PlacementDriveRecord = {
          driveId,
          companyName,
          hostCollegeId,
          driveTitle,
          roleTitle,
          roleDescription,
          workLocation:
            typeof body.workLocation === 'string' && body.workLocation.trim()
              ? sanitizeText(body.workLocation, 120)
              : null,
          employmentType:
            typeof body.employmentType === 'string' && body.employmentType.trim()
              ? sanitizeText(body.employmentType, 80)
              : null,
          compensationDetails:
            typeof body.compensationDetails === 'string' && body.compensationDetails.trim()
              ? sanitizeText(body.compensationDetails, 120)
              : null,
          workCultureDetails: null,
          eligibilityDetails:
            typeof body.eligibilityDetails === 'string' && body.eligibilityDetails.trim()
              ? sanitizeText(body.eligibilityDetails, 400)
              : null,
          driveStatus,
          publicationStatus,
          stages: buildFourStages(driveId, body),
          lastUpdatedAt: new Date().toISOString(),
          isSyntheticSample: true,
        };

        const created = await repositories.placements.createDrive(record);
        await repositories.auditLogs.append({
          actorUserId: principal.userId,
          actorRole: principal.roles[0]?.role ?? UserRole.PLACEMENT_REPRESENTATIVE,
          action: 'CREATE_PLACEMENT_DRIVE',
          entityType: 'PLACEMENT_DRIVE',
          entityId: created.driveId,
          summary: `Placement drive created for ${created.companyName} (${created.roleTitle}).`,
        });

        const colleges = await repositories.colleges.listActive();
        const collegeNames = new Map(colleges.map((c) => [c.collegeId, c.shortName]));
        const collegeOfficialNames = new Map(colleges.map((c) => [c.collegeId, c.officialName]));

        if (created.publicationStatus === ContentStatus.PUBLISHED) {
          await notifyStudentsForPlacement(repositories, {
            collegeId: created.hostCollegeId,
            driveId: created.driveId,
            title: `Placement update: ${created.companyName}`,
            message: `New placement drive published for ${created.companyName} — ${created.roleTitle} (${collegeNames.get(created.hostCollegeId) ?? created.hostCollegeId}).`,
            dedupeKey: `placement-drive-published:${created.driveId}`,
          });
        }

        sendSuccess(
          req,
          res,
          { drive: formatDriveDto(created, collegeNames, collegeOfficialNames) },
          dataSourceMode,
          201,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  // Edit placement drive (Placement Officer scoped to assigned branch, or Main Admin)
  router.patch(
    '/manage/drives/:driveId',
    requireAuth,
    requirePlacementOfficer,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const principal = req.principal!;
        const scope = getPlacementOfficerCollegeScope(principal)!;
        const driveId = req.params.driveId;
        if (!isValidId(driveId)) {
          throw new ValidationError('Invalid placement drive identifier.');
        }

        const existing = await repositories.placements.findDriveById(driveId);
        if (!existing) {
          throw new NotFoundError('Placement drive not found.');
        }
        if (!scope.isAdmin && existing.hostCollegeId !== scope.collegeId) {
          throw new ForbiddenError('You may only edit placement drives for your assigned branch.');
        }

        const body = (req.body ?? {}) as Record<string, unknown>;
        assertNoPrivateFields(body);

        const updated = await repositories.placements.updateDrive(driveId, (current) => {
          const rawStatus =
            typeof body.driveStatus === 'string'
              ? body.driveStatus.trim().toUpperCase()
              : current.driveStatus;
          const driveStatus = Object.values(EventStatus).includes(rawStatus as EventStatus)
            ? (rawStatus as EventStatus)
            : current.driveStatus;

          const rawPub =
            typeof body.publicationStatus === 'string'
              ? body.publicationStatus.trim().toUpperCase()
              : current.publicationStatus;
          const publicationStatus =
            rawPub === ContentStatus.DRAFT || rawPub === ContentStatus.PUBLISHED
              ? (rawPub as ContentStatus)
              : current.publicationStatus;

          return {
            ...current,
            companyName:
              typeof body.companyName === 'string' && sanitizeText(body.companyName, 120).length >= 2
                ? sanitizeText(body.companyName, 120)
                : current.companyName,
            roleTitle:
              typeof body.roleTitle === 'string' && sanitizeText(body.roleTitle, 120).length >= 2
                ? sanitizeText(body.roleTitle, 120)
                : current.roleTitle,
            driveTitle:
              typeof body.driveTitle === 'string' && sanitizeText(body.driveTitle, 160)
                ? sanitizeText(body.driveTitle, 160)
                : current.driveTitle,
            roleDescription:
              typeof body.roleDescription === 'string' &&
              sanitizeText(body.roleDescription, 1000).length >= 5
                ? sanitizeText(body.roleDescription, 1000)
                : current.roleDescription,
            workLocation:
              typeof body.workLocation === 'string'
                ? sanitizeText(body.workLocation, 120) || null
                : current.workLocation,
            employmentType:
              typeof body.employmentType === 'string'
                ? sanitizeText(body.employmentType, 80) || null
                : current.employmentType,
            compensationDetails:
              typeof body.compensationDetails === 'string'
                ? sanitizeText(body.compensationDetails, 120) || null
                : current.compensationDetails,
            eligibilityDetails:
              typeof body.eligibilityDetails === 'string'
                ? sanitizeText(body.eligibilityDetails, 400) || null
                : current.eligibilityDetails,
            driveStatus,
            publicationStatus,
            stages: buildFourStages(current.driveId, body, current.stages),
            lastUpdatedAt: new Date().toISOString(),
          };
        });

        if (!updated) {
          throw new NotFoundError('Placement drive not found.');
        }

        await repositories.auditLogs.append({
          actorUserId: principal.userId,
          actorRole: principal.roles[0]?.role ?? UserRole.PLACEMENT_REPRESENTATIVE,
          action: 'UPDATE_PLACEMENT_DRIVE',
          entityType: 'PLACEMENT_DRIVE',
          entityId: updated.driveId,
          summary: `Placement drive updated for ${updated.companyName} (${updated.roleTitle}).`,
        });

        const colleges = await repositories.colleges.listActive();
        const collegeNames = new Map(colleges.map((c) => [c.collegeId, c.shortName]));
        const collegeOfficialNames = new Map(colleges.map((c) => [c.collegeId, c.officialName]));

        if (
          existing.publicationStatus !== ContentStatus.PUBLISHED &&
          updated.publicationStatus === ContentStatus.PUBLISHED
        ) {
          await notifyStudentsForPlacement(repositories, {
            collegeId: updated.hostCollegeId,
            driveId: updated.driveId,
            title: `Placement update: ${updated.companyName}`,
            message: `Placement drive published for ${updated.companyName} — ${updated.roleTitle} (${collegeNames.get(updated.hostCollegeId) ?? updated.hostCollegeId}).`,
            dedupeKey: `placement-drive-published:${updated.driveId}`,
          });
        }

        sendSuccess(
          req,
          res,
          { drive: formatDriveDto(updated, collegeNames, collegeOfficialNames) },
          dataSourceMode,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  // Create placement result / outcome (strict consent & privacy enforcement)
  router.post(
    '/manage/outcomes',
    requireAuth,
    requirePlacementOfficer,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const principal = req.principal!;
        const scope = getPlacementOfficerCollegeScope(principal)!;
        const body = (req.body ?? {}) as Record<string, unknown>;
        assertNoPrivateFields(body);

        const errors: Record<string, string> = {};
        const companyName =
          typeof body.companyName === 'string' ? sanitizeText(body.companyName, 120) : '';
        if (companyName.length < 2) errors.companyName = 'Company name is required.';

        const roleTitle =
          typeof body.roleTitle === 'string' ? sanitizeText(body.roleTitle, 120) : '';
        if (roleTitle.length < 2) errors.roleTitle = 'Job role is required.';

        const outcomeType =
          typeof body.outcomeType === 'string' && sanitizeText(body.outcomeType, 80)
            ? sanitizeText(body.outcomeType, 80)
            : 'Selected';

        const batchYear =
          typeof body.batchYear === 'number'
            ? body.batchYear
            : Number.parseInt(String(body.batchYear ?? ''), 10);
        if (!Number.isInteger(batchYear) || batchYear < 2000 || batchYear > 2100) {
          errors.batchYear = 'Enter a valid graduation batch year.';
        }

        const aggregateCount =
          typeof body.aggregateCount === 'number'
            ? body.aggregateCount
            : Number.parseInt(String(body.aggregateCount ?? '0'), 10);
        if (!Number.isInteger(aggregateCount) || aggregateCount < 0 || aggregateCount > 10000) {
          errors.aggregateCount = 'Enter a valid non-negative count.';
        }

        const rawDisclosure =
          typeof body.disclosureStatus === 'string'
            ? body.disclosureStatus.trim().toUpperCase()
            : OutcomeDisclosureStatus.ANONYMISED;
        const disclosureStatus = Object.values(OutcomeDisclosureStatus).includes(
          rawDisclosure as OutcomeDisclosureStatus,
        )
          ? (rawDisclosure as OutcomeDisclosureStatus)
          : OutcomeDisclosureStatus.ANONYMISED;

        const collegeAuthorised = body.collegeAuthorised === true;
        const studentConsentGiven = body.studentConsentGiven === true;

        let studentDisplayName: string | null = null;
        let studentBranch: string | null = null;
        let studentCourse: string | null = null;

        if (disclosureStatus === OutcomeDisclosureStatus.APPROVED_NAMED) {
          if (!collegeAuthorised || !studentConsentGiven) {
            errors.consent =
              'Named placement results require BOTH college authorisation AND explicit student consent.';
          }
          studentDisplayName =
            typeof body.studentDisplayName === 'string'
              ? sanitizeText(body.studentDisplayName, 120)
              : '';
          studentBranch =
            typeof body.studentBranch === 'string' ? sanitizeText(body.studentBranch, 100) : '';
          studentCourse =
            typeof body.studentCourse === 'string' ? sanitizeText(body.studentCourse, 100) : '';
          if (!studentDisplayName) errors.studentDisplayName = 'Student name is required.';
          if (!studentBranch) errors.studentBranch = 'Branch is required.';
          if (!studentCourse) errors.studentCourse = 'Course is required.';
        }

        let collegeId = scope.collegeId ?? '';
        if (scope.isAdmin && typeof body.collegeId === 'string' && body.collegeId.trim()) {
          if (!isValidId(body.collegeId.trim())) {
            errors.collegeId = 'Select a valid branch.';
          } else {
            collegeId = body.collegeId.trim();
          }
        } else if (
          !scope.isAdmin &&
          typeof body.collegeId === 'string' &&
          body.collegeId.trim() !== '' &&
          body.collegeId.trim() !== scope.collegeId
        ) {
          throw new ForbiddenError(
            'Placement Officers may only publish results for their assigned branch.',
          );
        }

        let driveId: string | null = null;
        if (typeof body.driveId === 'string' && body.driveId.trim() !== '') {
          if (!isValidId(body.driveId.trim())) {
            errors.driveId = 'Select a valid placement drive.';
          } else {
            driveId = body.driveId.trim();
          }
        }

        if (Object.keys(errors).length > 0) {
          throw new ValidationError('Please correct the highlighted placement result fields.', errors);
        }

        const record: PlacementOutcomeRecord = {
          outcomeId: `outcome-${crypto.randomUUID()}`,
          driveId,
          companyName,
          collegeId,
          roleTitle,
          outcomeType,
          batchYear,
          aggregateCount,
          disclosureStatus,
          studentDisplayName,
          studentBranch,
          studentCourse,
          collegeAuthorised,
          studentConsentGiven,
          isSyntheticSample: true,
        };

        const created = await repositories.placements.createOutcome(record);
        await repositories.auditLogs.append({
          actorUserId: principal.userId,
          actorRole: principal.roles[0]?.role ?? UserRole.PLACEMENT_REPRESENTATIVE,
          action: 'CREATE_PLACEMENT_OUTCOME',
          entityType: 'PLACEMENT_OUTCOME',
          entityId: created.outcomeId,
          summary: `Placement result added for ${created.companyName} (${created.disclosureStatus}).`,
        });

        if (created.disclosureStatus !== OutcomeDisclosureStatus.PRIVATE) {
          await notifyStudentsForPlacement(repositories, {
            collegeId: created.collegeId,
            driveId: created.driveId,
            title: `Placement result published: ${created.companyName}`,
            message: `Authorised ${created.companyName} placement outcome (${created.roleTitle}, Batch ${created.batchYear}) is now available on Placements.`,
            dedupeKey: `placement-outcome-published:${created.outcomeId}:${created.disclosureStatus}`,
          });
        }

        sendSuccess(req, res, { outcome: created }, dataSourceMode, 201);
      } catch (err) {
        next(err);
      }
    },
  );

  // Update placement result / outcome (branch-scoped + strict consent & privacy checks)
  router.patch(
    '/manage/outcomes/:outcomeId',
    requireAuth,
    requirePlacementOfficer,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const principal = req.principal!;
        const scope = getPlacementOfficerCollegeScope(principal)!;
        const outcomeId = req.params.outcomeId;
        if (!isValidId(outcomeId)) {
          throw new ValidationError('Invalid placement outcome identifier.');
        }

        const existing = await repositories.placements.findOutcomeById(outcomeId);
        if (!existing) {
          throw new NotFoundError('Placement result not found.');
        }
        if (!scope.isAdmin && existing.collegeId !== scope.collegeId) {
          throw new ForbiddenError('You may only update placement results for your assigned branch.');
        }

        const body = (req.body ?? {}) as Record<string, unknown>;
        assertNoPrivateFields(body);

        const nextDisclosure =
          typeof body.disclosureStatus === 'string' &&
          Object.values(OutcomeDisclosureStatus).includes(
            body.disclosureStatus.trim().toUpperCase() as OutcomeDisclosureStatus,
          )
            ? (body.disclosureStatus.trim().toUpperCase() as OutcomeDisclosureStatus)
            : existing.disclosureStatus;

        const nextCollegeAuthorised =
          body.collegeAuthorised !== undefined
            ? body.collegeAuthorised === true
            : existing.collegeAuthorised === true;
        const nextStudentConsent =
          body.studentConsentGiven !== undefined
            ? body.studentConsentGiven === true
            : existing.studentConsentGiven === true;

        if (
          nextDisclosure === OutcomeDisclosureStatus.APPROVED_NAMED &&
          (!nextCollegeAuthorised || !nextStudentConsent)
        ) {
          throw new ValidationError(
            'Named placement results require BOTH college authorisation AND explicit student consent.',
            {
              consent: 'Check both college authorisation and student consent before publishing a named result.',
            },
          );
        }

        const updated = await repositories.placements.updateOutcome(outcomeId, (current) => ({
          ...current,
          outcomeType:
            typeof body.outcomeType === 'string' && sanitizeText(body.outcomeType, 80)
              ? sanitizeText(body.outcomeType, 80)
              : current.outcomeType,
          aggregateCount:
            body.aggregateCount !== undefined && Number.isInteger(Number(body.aggregateCount))
              ? Math.max(0, Math.min(10000, Number(body.aggregateCount)))
              : current.aggregateCount,
          batchYear:
            body.batchYear !== undefined && Number.isInteger(Number(body.batchYear))
              ? Number(body.batchYear)
              : current.batchYear,
          disclosureStatus: nextDisclosure,
          collegeAuthorised: nextCollegeAuthorised,
          studentConsentGiven: nextStudentConsent,
          studentDisplayName:
            nextDisclosure === OutcomeDisclosureStatus.APPROVED_NAMED
              ? typeof body.studentDisplayName === 'string'
                ? sanitizeText(body.studentDisplayName, 120) || current.studentDisplayName
                : current.studentDisplayName
              : null,
          studentBranch:
            nextDisclosure === OutcomeDisclosureStatus.APPROVED_NAMED
              ? typeof body.studentBranch === 'string'
                ? sanitizeText(body.studentBranch, 100) || current.studentBranch
                : current.studentBranch
              : null,
          studentCourse:
            nextDisclosure === OutcomeDisclosureStatus.APPROVED_NAMED
              ? typeof body.studentCourse === 'string'
                ? sanitizeText(body.studentCourse, 100) || current.studentCourse
                : current.studentCourse
              : null,
        }));

        if (!updated) {
          throw new NotFoundError('Placement result not found.');
        }

        await repositories.auditLogs.append({
          actorUserId: principal.userId,
          actorRole: principal.roles[0]?.role ?? UserRole.PLACEMENT_REPRESENTATIVE,
          action: 'UPDATE_PLACEMENT_OUTCOME',
          entityType: 'PLACEMENT_OUTCOME',
          entityId: updated.outcomeId,
          summary: `Placement result updated for ${updated.companyName} (${updated.disclosureStatus}).`,
        });

        if (
          existing.disclosureStatus === OutcomeDisclosureStatus.PRIVATE &&
          updated.disclosureStatus !== OutcomeDisclosureStatus.PRIVATE
        ) {
          await notifyStudentsForPlacement(repositories, {
            collegeId: updated.collegeId,
            driveId: updated.driveId,
            title: `Placement result published: ${updated.companyName}`,
            message: `Authorised ${updated.companyName} placement outcome (${updated.roleTitle}, Batch ${updated.batchYear}) is now available on Placements.`,
            dedupeKey: `placement-outcome-published:${updated.outcomeId}:${updated.disclosureStatus}`,
          });
        }

        sendSuccess(req, res, { outcome: updated }, dataSourceMode);
      } catch (err) {
        next(err);
      }
    },
  );

  // Public/Student Placements Listing with Company Search & Branch Filter (published & privacy-safe only)
  router.get(
    '/',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const rawSearch =
          typeof req.query.search === 'string' ? sanitizeText(req.query.search, 100).toLowerCase() : '';
        const rawCollegeId =
          typeof req.query.collegeId === 'string' ? req.query.collegeId.trim() : '';

        let selectedCollegeId: string | null = null;
        if (rawCollegeId && rawCollegeId.toUpperCase() !== 'ALL') {
          if (!isValidId(rawCollegeId)) {
            throw new ValidationError('Invalid branch filter.', {
              collegeId: 'Choose a valid KLE branch.',
            });
          }
          selectedCollegeId = rawCollegeId;
        }

        const [colleges, publishedDrives, allOutcomes] = await Promise.all([
          repositories.colleges.listActive(),
          repositories.placements.listPublishedDrives(),
          repositories.placements.listAllOutcomes(),
        ]);

        const collegeNames = new Map(colleges.map((c) => [c.collegeId, c.shortName]));
        const collegeOfficialNames = new Map(colleges.map((c) => [c.collegeId, c.officialName]));

        const filteredDrives = publishedDrives
          .filter((drive) => {
            if (selectedCollegeId && drive.hostCollegeId !== selectedCollegeId) {
              return false;
            }
            if (rawSearch) {
              const haystack = `${drive.companyName} ${drive.driveTitle} ${drive.roleTitle}`.toLowerCase();
              if (!haystack.includes(rawSearch)) {
                return false;
              }
            }
            return true;
          })
          .map((drive) => formatDriveDto(drive, collegeNames, collegeOfficialNames));

        const authorisedOutcomes = allOutcomes
          .filter((outcome) => {
            if (!isOutcomeAuthorisedForPublic(outcome)) {
              return false;
            }
            if (selectedCollegeId && outcome.collegeId !== selectedCollegeId) {
              return false;
            }
            if (rawSearch) {
              const haystack = `${outcome.companyName} ${outcome.roleTitle}`.toLowerCase();
              if (!haystack.includes(rawSearch)) {
                return false;
              }
            }
            return true;
          })
          .map((outcome) => formatPublicOutcome(outcome, collegeNames));

        sendSuccess(
          req,
          res,
          {
            drives: filteredDrives,
            outcomes: authorisedOutcomes,
            colleges: colleges.map((c) => ({
              collegeId: c.collegeId,
              shortName: c.shortName,
              officialName: c.officialName,
              isSyntheticSample: c.isSyntheticSample,
            })),
            appliedFilters: {
              search: rawSearch,
              collegeId: selectedCollegeId ?? 'ALL',
            },
            isSyntheticSample: true,
          },
          dataSourceMode,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  // Single Published Placement Drive Details (published & privacy-safe only)
  router.get(
    '/:driveId',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const driveId = req.params.driveId;
        if (!isValidId(driveId)) {
          throw new ValidationError('Invalid placement drive identifier.');
        }

        const drive = await repositories.placements.findDriveById(driveId);
        if (!drive || drive.publicationStatus !== ContentStatus.PUBLISHED) {
          throw new NotFoundError('Placement drive not found or not published.');
        }

        const [colleges, allOutcomes] = await Promise.all([
          repositories.colleges.listActive(),
          repositories.placements.listAllOutcomes(),
        ]);

        const collegeNames = new Map(colleges.map((c) => [c.collegeId, c.shortName]));
        const collegeOfficialNames = new Map(colleges.map((c) => [c.collegeId, c.officialName]));

        const outcomes = allOutcomes
          .filter((o) => o.driveId === drive.driveId && isOutcomeAuthorisedForPublic(o))
          .map((o) => formatPublicOutcome(o, collegeNames));

        sendSuccess(
          req,
          res,
          {
            drive: formatDriveDto(drive, collegeNames, collegeOfficialNames),
            outcomes,
            isSyntheticSample: true,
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
