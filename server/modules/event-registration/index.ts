/**
 * Event Registration, Home-College Shortlisting & Final List Export Router
 * (Stage 8 + Stage 9 — v2.0 Internal Mock Persistence).
 *
 * Implements:
 * - POST   /api/v1/registrations                                        (student registers; routed to student's homeCollegeId)
 * - GET    /api/v1/registrations/mine                                   (authenticated student's own registrations only)
 * - GET    /api/v1/registrations/home-review                            (authorised professor/Principal of student's home college)
 * - POST   /api/v1/registrations/home-review/events/:eventId/submit-final-list
 *                                                                       (explicitly submits ONLY Selected entries to organising college & locks list)
 * - GET    /api/v1/registrations/organising/events                      (organising college sees ONLY explicitly submitted final lists)
 * - GET    /api/v1/registrations/organising/events/:eventId/final-list  (selected-only entries for organising college)
 * - GET    /api/v1/registrations/organising/events/:eventId/export?format=xlsx|pdf
 *                                                                       (download final selected list as XLSX or PDF)
 * - GET    /api/v1/registrations/:registrationId                        (owner student read only; 403 otherwise)
 * - PUT/PATCH/DELETE /api/v1/registrations/:registrationId              (explicitly forbidden: student-submitted details are immutable)
 * - POST   /api/v1/registrations/:registrationId/cancel                 (owner student; strictly Pending-only, else 409)
 * - POST   /api/v1/registrations/:registrationId/status                 (authorised home-college professor/Principal ONLY;
 *                                                                        team-level unified decision; notifies student/team leader)
 */

import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type {
  EventRegistrationRecord,
  FinalListEntryRecord,
  FinalListSubmissionRecord,
  RepositoryRegistry,
  TeamMemberRecord,
} from '../../repositories/interfaces.ts';
import { sendSuccess } from '../../shared/api-response.ts';
import {
  getBranchPrincipalCollegeId,
  isBranchPrincipalOnly,
  isMainAdmin,
  requireAuth,
} from '../../shared/auth.ts';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../shared/errors.ts';
import {
  AccountStatus,
  DataSourceMode,
  EventStatus,
  UserRole,
} from '../../shared/types.ts';
import { isValidId } from '../../shared/validation.ts';
import {
  generateFinalListPdfBuffer,
  generateFinalListXlsxBuffer,
  safeDownloadFilename,
} from './exportService.ts';

const PHONE_REGEX = /^[+]?[\d\s()-]{7,20}$/;
const REGISTER_NUMBER_REGEX = /^[A-Za-z0-9/_-]{3,40}$/;
const MAX_TEAM_ADDITIONAL_MEMBERS = 9;

function sanitizePlainText(raw: string, maxLength: number): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function getAssignedProfessorCollegeId(
  principal: NonNullable<Request['principal']>,
): string | null {
  if (principal.accountStatus !== AccountStatus.ACTIVE) {
    return null;
  }
  if (isMainAdmin(principal)) {
    return null;
  }
  if (isBranchPrincipalOnly(principal)) {
    return getBranchPrincipalCollegeId(principal);
  }
  const facultyAssignment = principal.roles.find(
    (assignment) =>
      (assignment.role === UserRole.TEACHER ||
        assignment.role === UserRole.CLUB_REPRESENTATIVE) &&
      assignment.collegeId !== null,
  );
  return facultyAssignment?.collegeId ?? principal.collegeId ?? null;
}

function isAuthorisedBranchProfessor(principal: NonNullable<Request['principal']>): boolean {
  if (principal.accountStatus !== AccountStatus.ACTIVE) {
    return false;
  }
  if (isMainAdmin(principal)) {
    return false;
  }
  const hasFacultyRole = principal.roles.some(
    (assignment) =>
      assignment.role === UserRole.TEACHER ||
      assignment.role === UserRole.CLUB_REPRESENTATIVE,
  );
  return hasFacultyRole && getAssignedProfessorCollegeId(principal) !== null;
}

function requireActiveStudent(req: Request, _res: Response, next: NextFunction): void {
  const principal = req.principal;
  if (!principal) {
    next(new ForbiddenError('Authentication is required to register for events.'));
    return;
  }
  if (principal.accountStatus !== AccountStatus.ACTIVE) {
    next(new ForbiddenError('Your student account must be active to access event registrations.'));
    return;
  }
  const isStudent = principal.roles.some((assignment) => assignment.role === UserRole.STUDENT);
  if (!isStudent) {
    next(
      new ForbiddenError(
        'Only active student accounts may submit or manage student event registrations.',
      ),
    );
    return;
  }
  next();
}

function requireBranchProfessor(req: Request, _res: Response, next: NextFunction): void {
  const principal = req.principal;
  if (!principal) {
    next(new ForbiddenError('Authentication is required.'));
    return;
  }
  if (!isAuthorisedBranchProfessor(principal)) {
    next(
      new ForbiddenError(
        'Only an active authorised professor or Principal assigned to a KLE branch may access this workflow.',
      ),
    );
    return;
  }
  next();
}

function parseSemester(raw: unknown, fieldKey: string, errors: Record<string, string>): number | null {
  const parsed =
    typeof raw === 'number'
      ? raw
      : typeof raw === 'string' && raw.trim() !== ''
        ? Number.parseInt(raw.trim(), 10)
        : Number.NaN;
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 8) {
    errors[fieldKey] = 'Select a semester between 1 and 8.';
    return null;
  }
  return parsed;
}

function parsePhone(
  raw: unknown,
  fieldKey: string,
  label: string,
  errors: Record<string, string>,
): string {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value || !PHONE_REGEX.test(value)) {
    errors[fieldKey] = `Enter a valid ${label} (7 to 20 digits/characters).`;
    return '';
  }
  return value;
}

function parseRegisterNumber(
  raw: unknown,
  fieldKey: string,
  label: string,
  errors: Record<string, string>,
): string {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value || !REGISTER_NUMBER_REGEX.test(value)) {
    errors[fieldKey] = `Enter a valid ${label} (3 to 40 letters, numbers, -, _, or /).`;
    return '';
  }
  return value;
}

function parseRequiredText(
  raw: unknown,
  fieldKey: string,
  label: string,
  maxLength: number,
  errors: Record<string, string>,
): string {
  const value = typeof raw === 'string' ? sanitizePlainText(raw, maxLength) : '';
  if (value.length < 2) {
    errors[fieldKey] = `${label} is required (minimum 2 characters).`;
    return '';
  }
  return value;
}

function formatRegistrationDto(record: EventRegistrationRecord) {
  return {
    registrationId: record.registrationId,
    eventId: record.eventId,
    eventName: record.eventName,
    organisingCollegeId: record.organisingCollegeId,
    organisingCollegeName: record.organisingCollegeName,
    homeCollegeId: record.homeCollegeId,
    homeCollegeName: record.homeCollegeName,
    registrationType: record.registrationType,
    fullName: record.fullName,
    phoneNumber: record.phoneNumber,
    registerNumber: record.registerNumber,
    semester: record.semester,
    teamName: record.teamName,
    leaderName: record.leaderName,
    leaderPhone: record.leaderPhone,
    leaderRegisterNumber: record.leaderRegisterNumber,
    leaderSemester: record.leaderSemester,
    members: record.members.map((member) => ({
      fullName: member.fullName,
      registerNumber: member.registerNumber,
      phoneNumber: member.phoneNumber,
      semester: member.semester,
    })),
    teamSelectionUnified: record.teamSelectionUnified,
    status: record.status,
    registeredAt: record.registeredAt,
    cancelledAt: record.cancelledAt,
    statusUpdatedAt: record.statusUpdatedAt,
    statusNote: record.statusNote,
    isSyntheticSample: record.isSyntheticSample,
  };
}

function toFinalListEntry(record: EventRegistrationRecord): FinalListEntryRecord {
  return {
    registrationId: record.registrationId,
    homeCollegeId: record.homeCollegeId,
    homeCollegeName: record.homeCollegeName,
    registrationType: record.registrationType,
    fullName: record.fullName,
    phoneNumber: record.phoneNumber,
    registerNumber: record.registerNumber,
    semester: record.semester,
    teamName: record.teamName,
    leaderName: record.leaderName,
    leaderPhone: record.leaderPhone,
    leaderRegisterNumber: record.leaderRegisterNumber,
    leaderSemester: record.leaderSemester,
    members: record.members.map((member) => ({ ...member })),
    registeredAt: record.registeredAt,
    status: 'SELECTED',
  };
}

export function createEventRegistrationRouter(
  repositories: RepositoryRegistry,
  dataSourceMode: DataSourceMode,
): Router {
  const router = Router();

  // Create a new event registration (routed strictly to student's homeCollegeId)
  router.post(
    '/',
    requireAuth,
    requireActiveStudent,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const principal = req.principal!;
        const body = (req.body ?? {}) as Record<string, unknown>;
        const errors: Record<string, string> = {};

        const rawEventId = typeof body.eventId === 'string' ? body.eventId.trim() : '';
        if (!isValidId(rawEventId)) {
          throw new ValidationError('Invalid event identifier.', {
            eventId: 'Select a valid approved event to register.',
          });
        }

        const rawType =
          typeof body.registrationType === 'string'
            ? body.registrationType.trim().toUpperCase()
            : '';
        if (rawType !== 'INDIVIDUAL' && rawType !== 'TEAM') {
          throw new ValidationError('Choose Individual or Team registration.', {
            registrationType: 'Must be INDIVIDUAL or TEAM.',
          });
        }

        const homeCollegeId = principal.collegeId;
        if (!homeCollegeId) {
          throw new ForbiddenError(
            'Your student account must be linked to a KLE home college before registering.',
          );
        }

        // Verify event exists, is PUBLISHED, and is UPCOMING
        const event = await repositories.events.findPublishedById(rawEventId);
        if (!event) {
          throw new NotFoundError('Event not found or not published for student registration.');
        }
        if (event.lifecycleStatus !== EventStatus.UPCOMING) {
          throw new ConflictError('Registration is closed for this event.');
        }

        // Prevent duplicate active registration for the same student + event
        const existingActive = await repositories.registrations.findActiveForStudentAndEvent(
          principal.userId,
          event.eventId,
        );
        if (existingActive) {
          throw new ConflictError(
            'You already have an active registration for this event. View it in My Registrations.',
          );
        }

        const [organisingCollege, homeCollege] = await Promise.all([
          repositories.colleges.findById(event.hostCollegeId),
          repositories.colleges.findById(homeCollegeId),
        ]);
        const organisingCollegeName =
          organisingCollege?.officialName ?? organisingCollege?.shortName ?? event.hostCollegeId;
        const homeCollegeName =
          homeCollege?.officialName ?? homeCollege?.shortName ?? homeCollegeId;
        const now = new Date().toISOString();

        let record: EventRegistrationRecord;

        if (rawType === 'INDIVIDUAL') {
          const fullName = parseRequiredText(body.fullName, 'fullName', 'Full name', 120, errors);
          const phoneNumber = parsePhone(body.phoneNumber, 'phoneNumber', 'phone number', errors);
          const registerNumber = parseRegisterNumber(
            body.registerNumber,
            'registerNumber',
            'register number',
            errors,
          );
          const semester = parseSemester(body.semester, 'semester', errors);

          if (Object.keys(errors).length > 0 || semester === null) {
            throw new ValidationError('Please correct the highlighted registration fields.', errors);
          }

          record = {
            registrationId: `reg-${crypto.randomUUID()}`,
            eventId: event.eventId,
            eventName: event.title,
            organisingCollegeId: event.hostCollegeId,
            organisingCollegeName,
            homeCollegeId,
            homeCollegeName,
            studentUserId: principal.userId,
            studentEmail: principal.email,
            registrationType: 'INDIVIDUAL',
            fullName,
            phoneNumber,
            registerNumber,
            semester,
            teamName: null,
            leaderName: null,
            leaderPhone: null,
            leaderRegisterNumber: null,
            leaderSemester: null,
            members: [],
            teamSelectionUnified: false,
            status: 'PENDING',
            registeredAt: now,
            cancelledAt: null,
            statusUpdatedAt: null,
            statusUpdatedByUserId: null,
            statusUpdatedByName: null,
            statusNote: null,
            isSyntheticSample: true,
          };
        } else {
          const teamName = parseRequiredText(body.teamName, 'teamName', 'Team name', 100, errors);
          const leaderName = parseRequiredText(
            body.leaderName,
            'leaderName',
            'Team leader name',
            120,
            errors,
          );
          const leaderPhone = parsePhone(
            body.leaderPhone,
            'leaderPhone',
            'team leader phone number',
            errors,
          );
          const leaderRegisterNumber = parseRegisterNumber(
            body.leaderRegisterNumber,
            'leaderRegisterNumber',
            'team leader register number',
            errors,
          );
          const leaderSemester = parseSemester(body.leaderSemester, 'leaderSemester', errors);

          const rawMembers = body.members;
          const validatedMembers: TeamMemberRecord[] = [];
          if (!Array.isArray(rawMembers) || rawMembers.length === 0) {
            errors.members = 'Add at least one team member alongside the team leader.';
          } else if (rawMembers.length > MAX_TEAM_ADDITIONAL_MEMBERS) {
            errors.members = `Maximum ${MAX_TEAM_ADDITIONAL_MEMBERS} additional team members are allowed per submission.`;
          } else {
            rawMembers.forEach((rawMember, index) => {
              if (!rawMember || typeof rawMember !== 'object' || Array.isArray(rawMember)) {
                errors[`members.${index}.fullName`] = `Team member #${index + 1} details are invalid.`;
                return;
              }
              const memberObj = rawMember as Record<string, unknown>;
              const memberName = parseRequiredText(
                memberObj.fullName,
                `members.${index}.fullName`,
                `Member #${index + 1} full name`,
                120,
                errors,
              );
              let memberRegNo: string | null = null;
              if (
                typeof memberObj.registerNumber === 'string' &&
                memberObj.registerNumber.trim() !== ''
              ) {
                memberRegNo = parseRegisterNumber(
                  memberObj.registerNumber,
                  `members.${index}.registerNumber`,
                  `member #${index + 1} register number`,
                  errors,
                );
              }
              let memberPhone: string | null = null;
              if (
                typeof memberObj.phoneNumber === 'string' &&
                memberObj.phoneNumber.trim() !== ''
              ) {
                memberPhone = parsePhone(
                  memberObj.phoneNumber,
                  `members.${index}.phoneNumber`,
                  `member #${index + 1} phone number`,
                  errors,
                );
              }
              let memberSemester: number | null = null;
              if (
                memberObj.semester !== undefined &&
                memberObj.semester !== null &&
                String(memberObj.semester).trim() !== ''
              ) {
                memberSemester = parseSemester(
                  memberObj.semester,
                  `members.${index}.semester`,
                  errors,
                );
              }
              if (memberName) {
                validatedMembers.push({
                  fullName: memberName,
                  registerNumber: memberRegNo,
                  phoneNumber: memberPhone,
                  semester: memberSemester,
                });
              }
            });
          }

          if (Object.keys(errors).length > 0 || leaderSemester === null) {
            throw new ValidationError(
              'Please correct the highlighted team registration fields.',
              errors,
            );
          }

          record = {
            registrationId: `reg-${crypto.randomUUID()}`,
            eventId: event.eventId,
            eventName: event.title,
            organisingCollegeId: event.hostCollegeId,
            organisingCollegeName,
            homeCollegeId,
            homeCollegeName,
            studentUserId: principal.userId,
            studentEmail: principal.email,
            registrationType: 'TEAM',
            fullName: leaderName,
            phoneNumber: leaderPhone,
            registerNumber: leaderRegisterNumber,
            semester: leaderSemester,
            teamName,
            leaderName,
            leaderPhone,
            leaderRegisterNumber,
            leaderSemester,
            members: validatedMembers,
            teamSelectionUnified: true,
            status: 'PENDING',
            registeredAt: now,
            cancelledAt: null,
            statusUpdatedAt: null,
            statusUpdatedByUserId: null,
            statusUpdatedByName: null,
            statusNote: null,
            isSyntheticSample: true,
          };
        }

        const created = await repositories.registrations.create(record);

        await repositories.auditLogs.append({
          actorUserId: principal.userId,
          actorRole: UserRole.STUDENT,
          action:
            created.registrationType === 'TEAM'
              ? 'REGISTER_EVENT_TEAM'
              : 'REGISTER_EVENT_INDIVIDUAL',
          entityType: 'EVENT_REGISTRATION',
          entityId: created.registrationId,
          summary:
            created.registrationType === 'TEAM'
              ? `Simulated team registration "${created.teamName}" routed to home college ${created.homeCollegeName} for ${event.title}.`
              : `Simulated individual registration routed to home college ${created.homeCollegeName} for ${event.title}.`,
        });

        // Internal notification to the submitting student / team leader ONLY (never sent directly to organising college)
        await repositories.notifications.append({
          recipientUserId: principal.userId,
          title: `Registration submitted: ${event.title}`,
          message:
            created.registrationType === 'TEAM'
              ? `Your team "${created.teamName}" has been routed to your home college (${created.homeCollegeName}) for review (Status: Pending).`
              : `Your registration for ${event.title} has been routed to your home college (${created.homeCollegeName}) for review (Status: Pending).`,
          eventId: event.eventId,
          decision: 'INFO',
          category: 'REGISTRATION_DECISION',
          organisingCollegeName: created.organisingCollegeName,
          dedupeKey: `reg-submitted:${created.registrationId}`,
        });

        sendSuccess(
          req,
          res,
          {
            message: 'Registration successful!',
            registration: formatRegistrationDto(created),
          },
          dataSourceMode,
          201,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  // List ONLY the signed-in student's own registrations
  router.get(
    '/mine',
    requireAuth,
    requireActiveStudent,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const principal = req.principal!;
        const records = await repositories.registrations.listByStudent(principal.userId);
        sendSuccess(
          req,
          res,
          {
            registrations: records.map(formatRegistrationDto),
            isSyntheticSample: true,
          },
          dataSourceMode,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  // Stage 9: Home-college professor review queue (strictly scoped to professor's own homeCollegeId)
  router.get(
    '/home-review',
    requireAuth,
    requireBranchProfessor,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const principal = req.principal!;
        const homeCollegeId = getAssignedProfessorCollegeId(principal)!;

        const [college, registrations, submissions] = await Promise.all([
          repositories.colleges.findById(homeCollegeId),
          repositories.registrations.listByHomeCollege(homeCollegeId),
          repositories.finalSubmissions.listByHomeCollege(homeCollegeId),
        ]);

        const submissionsByEvent = new Map(submissions.map((sub) => [sub.eventId, sub]));

        const grouped = new Map<
          string,
          {
            eventId: string;
            eventName: string;
            organisingCollegeId: string;
            organisingCollegeName: string;
            registrations: ReturnType<typeof formatRegistrationDto>[];
            counts: {
              pending: number;
              selected: number;
              notSelected: number;
              cancelled: number;
            };
            finalSubmission: {
              submissionId: string;
              submittedAt: string;
              submittedByName: string;
              selectedCount: number;
            } | null;
          }
        >();

        for (const reg of registrations) {
          let group = grouped.get(reg.eventId);
          if (!group) {
            const sub = submissionsByEvent.get(reg.eventId) ?? null;
            group = {
              eventId: reg.eventId,
              eventName: reg.eventName,
              organisingCollegeId: reg.organisingCollegeId,
              organisingCollegeName: reg.organisingCollegeName,
              registrations: [],
              counts: { pending: 0, selected: 0, notSelected: 0, cancelled: 0 },
              finalSubmission: sub
                ? {
                    submissionId: sub.submissionId,
                    submittedAt: sub.submittedAt,
                    submittedByName: sub.submittedByName,
                    selectedCount: sub.selectedEntries.length,
                  }
                : null,
            };
            grouped.set(reg.eventId, group);
          }

          group.registrations.push(formatRegistrationDto(reg));
          if (reg.status === 'PENDING') group.counts.pending += 1;
          else if (reg.status === 'SELECTED') group.counts.selected += 1;
          else if (reg.status === 'NOT_SELECTED') group.counts.notSelected += 1;
          else if (reg.status === 'CANCELLED') group.counts.cancelled += 1;
        }

        sendSuccess(
          req,
          res,
          {
            homeCollegeId,
            homeCollegeName: college?.officialName ?? college?.shortName ?? homeCollegeId,
            eventGroups: Array.from(grouped.values()),
            isSyntheticSample: true,
          },
          dataSourceMode,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  // Stage 9: Explicit Submit Final List — sends ONLY SELECTED entries from home college to organising college
  router.post(
    '/home-review/events/:eventId/submit-final-list',
    requireAuth,
    requireBranchProfessor,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const principal = req.principal!;
        const homeCollegeId = getAssignedProfessorCollegeId(principal)!;
        const eventId = req.params.eventId;
        if (!isValidId(eventId)) {
          throw new ValidationError('Invalid event identifier.');
        }

        const existingSubmission = await repositories.finalSubmissions.findByEventAndHomeCollege(
          eventId,
          homeCollegeId,
        );
        if (existingSubmission) {
          throw new ConflictError(
            'Final selected list has already been submitted for this event and your college.',
          );
        }

        const homeRegistrations = (
          await repositories.registrations.listByHomeCollege(homeCollegeId)
        ).filter((item) => item.eventId === eventId);

        if (homeRegistrations.length === 0) {
          throw new NotFoundError('No registrations from your college found for this event.');
        }

        // STRICT RULE: Only SELECTED entries are included — never Pending, Not Selected, or Cancelled!
        const selectedOnly = homeRegistrations.filter((item) => item.status === 'SELECTED');
        if (selectedOnly.length === 0) {
          throw new ValidationError(
            'Select at least one student or team before clicking Submit Final List.',
          );
        }

        const event = await repositories.events.findById(eventId);
        const [homeCollege, orgCollege] = await Promise.all([
          repositories.colleges.findById(homeCollegeId),
          repositories.colleges.findById(
            event?.hostCollegeId ?? homeRegistrations[0]!.organisingCollegeId,
          ),
        ]);

        const organisingCollegeId =
          event?.hostCollegeId ?? homeRegistrations[0]!.organisingCollegeId;
        const organisingCollegeName =
          orgCollege?.officialName ??
          orgCollege?.shortName ??
          homeRegistrations[0]!.organisingCollegeName;
        const homeCollegeName =
          homeCollege?.officialName ?? homeCollege?.shortName ?? homeCollegeId;

        const submittedAt = new Date().toISOString();
        const submission: FinalListSubmissionRecord = {
          submissionId: `final-${crypto.randomUUID()}`,
          eventId,
          eventName: event?.title ?? homeRegistrations[0]!.eventName,
          organisingCollegeId,
          organisingCollegeName,
          homeCollegeId,
          homeCollegeName,
          submittedByUserId: principal.userId,
          submittedByName: principal.displayName,
          submittedAt,
          selectedEntries: selectedOnly.map(toFinalListEntry),
          isSyntheticSample: true,
        };

        const saved = await repositories.finalSubmissions.create(submission);

        await repositories.auditLogs.append({
          actorUserId: principal.userId,
          actorRole: principal.roles[0]?.role ?? UserRole.TEACHER,
          action: 'SUBMIT_FINAL_SELECTED_LIST',
          entityType: 'FINAL_LIST_SUBMISSION',
          entityId: saved.submissionId,
          summary: `Final selected list (${saved.selectedEntries.length} selected entries) submitted from ${homeCollegeName} to ${organisingCollegeName} for ${saved.eventName}.`,
        });

        // Notify organising college event submitter if recorded
        if (event?.submittedByUserId) {
          await repositories.notifications.append({
            recipientUserId: event.submittedByUserId,
            title: `Final selected list received: ${saved.eventName}`,
            message: `${homeCollegeName} submitted their final list with ${saved.selectedEntries.length} selected entr${saved.selectedEntries.length === 1 ? 'y' : 'ies'}. View and export in XLSX or PDF from Manage Registrations.`,
            eventId: saved.eventId,
            decision: 'INFO',
            category: 'REGISTRATION_DECISION',
            organisingCollegeName: saved.organisingCollegeName,
            dedupeKey: `final-list:${saved.submissionId}`,
          });
        }

        sendSuccess(
          req,
          res,
          {
            message: 'Final selected list submitted to the organising college.',
            submission: {
              submissionId: saved.submissionId,
              eventId: saved.eventId,
              eventName: saved.eventName,
              homeCollegeId: saved.homeCollegeId,
              homeCollegeName: saved.homeCollegeName,
              organisingCollegeId: saved.organisingCollegeId,
              organisingCollegeName: saved.organisingCollegeName,
              submittedAt: saved.submittedAt,
              submittedByName: saved.submittedByName,
              selectedCount: saved.selectedEntries.length,
            },
          },
          dataSourceMode,
          201,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  // Stage 9: Organising college view — lists ONLY events with explicitly submitted final lists
  router.get(
    '/organising/events',
    requireAuth,
    requireBranchProfessor,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const principal = req.principal!;
        const organisingCollegeId = getAssignedProfessorCollegeId(principal)!;

        const [college, branchEvents, submissions] = await Promise.all([
          repositories.colleges.findById(organisingCollegeId),
          repositories.events.listByCollege(organisingCollegeId),
          repositories.finalSubmissions.listByOrganisingCollege(organisingCollegeId),
        ]);

        const submissionsByEvent = new Map<string, FinalListSubmissionRecord[]>();
        for (const sub of submissions) {
          const list = submissionsByEvent.get(sub.eventId) ?? [];
          list.push(sub);
          submissionsByEvent.set(sub.eventId, list);
        }

        const events = branchEvents.map((event) => {
          const eventSubs = submissionsByEvent.get(event.eventId) ?? [];
          const selectedEntries = eventSubs.flatMap((sub) => sub.selectedEntries);
          return {
            eventId: event.eventId,
            eventName: event.title,
            organisingCollegeId: event.hostCollegeId,
            organisingCollegeName: college?.officialName ?? college?.shortName ?? event.hostCollegeId,
            hasSubmittedFinalList: eventSubs.length > 0,
            submittedColleges: eventSubs.map((sub) => ({
              homeCollegeId: sub.homeCollegeId,
              homeCollegeName: sub.homeCollegeName,
              submittedByName: sub.submittedByName,
              submittedAt: sub.submittedAt,
              selectedCount: sub.selectedEntries.length,
            })),
            totalSelectedCount: selectedEntries.length,
            selectedEntries,
          };
        });

        sendSuccess(
          req,
          res,
          {
            organisingCollegeId,
            organisingCollegeName:
              college?.officialName ?? college?.shortName ?? organisingCollegeId,
            events,
            isSyntheticSample: true,
          },
          dataSourceMode,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  // Stage 9: Organising college view of ONE event's submitted selected-only list
  router.get(
    '/organising/events/:eventId/final-list',
    requireAuth,
    requireBranchProfessor,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const principal = req.principal!;
        const organisingCollegeId = getAssignedProfessorCollegeId(principal)!;
        const eventId = req.params.eventId;
        if (!isValidId(eventId)) {
          throw new ValidationError('Invalid event identifier.');
        }

        const event = await repositories.events.findById(eventId);
        if (!event) {
          throw new NotFoundError('Event not found.');
        }
        if (event.hostCollegeId !== organisingCollegeId) {
          throw new ForbiddenError(
            'Only an authorised professor of the organising college may view this event final list.',
          );
        }

        const submissions = await repositories.finalSubmissions.listByEvent(eventId);
        const college = await repositories.colleges.findById(event.hostCollegeId);

        sendSuccess(
          req,
          res,
          {
            eventId: event.eventId,
            eventName: event.title,
            organisingCollegeName:
              college?.officialName ?? college?.shortName ?? event.hostCollegeId,
            hasSubmittedFinalList: submissions.length > 0,
            submittedColleges: submissions.map((sub) => ({
              homeCollegeId: sub.homeCollegeId,
              homeCollegeName: sub.homeCollegeName,
              submittedByName: sub.submittedByName,
              submittedAt: sub.submittedAt,
              selectedCount: sub.selectedEntries.length,
            })),
            selectedEntries: submissions.flatMap((sub) => sub.selectedEntries),
            isSyntheticSample: true,
          },
          dataSourceMode,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  // Stage 9: Organising college export of submitted selected-only list (XLSX or PDF)
  router.get(
    '/organising/events/:eventId/export',
    requireAuth,
    requireBranchProfessor,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const principal = req.principal!;
        const organisingCollegeId = getAssignedProfessorCollegeId(principal)!;
        const eventId = req.params.eventId;
        if (!isValidId(eventId)) {
          throw new ValidationError('Invalid event identifier.');
        }

        const format =
          typeof req.query.format === 'string' ? req.query.format.trim().toLowerCase() : '';
        if (format !== 'xlsx' && format !== 'pdf') {
          throw new ValidationError('Export format must be xlsx or pdf.', {
            format: 'Supported formats are xlsx and pdf.',
          });
        }

        const event = await repositories.events.findById(eventId);
        if (!event) {
          throw new NotFoundError('Event not found.');
        }
        if (event.hostCollegeId !== organisingCollegeId) {
          throw new ForbiddenError(
            'Only an authorised professor of the organising college may download this final list.',
          );
        }

        const submissions = await repositories.finalSubmissions.listByEvent(eventId);
        if (submissions.length === 0) {
          throw new ConflictError(
            'No final selected list has been submitted for this event yet.',
          );
        }

        const college = await repositories.colleges.findById(event.hostCollegeId);
        const selectedEntries = submissions.flatMap((sub) => sub.selectedEntries);
        const meta = {
          eventId: event.eventId,
          eventName: event.title,
          organisingCollegeName:
            college?.officialName ?? college?.shortName ?? event.hostCollegeId,
          generatedAt: new Date().toISOString(),
          entries: selectedEntries,
        };

        const filename = safeDownloadFilename(event.title, format);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

        if (format === 'xlsx') {
          const buffer = await generateFinalListXlsxBuffer(meta);
          res.setHeader(
            'Content-Type',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          );
          res.status(200).send(buffer);
        } else {
          const buffer = await generateFinalListPdfBuffer(meta);
          res.setHeader('Content-Type', 'application/pdf');
          res.status(200).send(buffer);
        }
      } catch (err) {
        next(err);
      }
    },
  );

  // Read single registration — owner student only (cross-student privacy isolation)
  router.get(
    '/:registrationId',
    requireAuth,
    requireActiveStudent,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const registrationId = req.params.registrationId;
        if (!isValidId(registrationId)) {
          throw new ValidationError('Invalid registration identifier.');
        }

        const record = await repositories.registrations.findById(registrationId);
        if (!record) {
          throw new NotFoundError('Registration not found.');
        }
        if (record.studentUserId !== req.principal!.userId) {
          throw new ForbiddenError('You may only view your own event registrations.');
        }

        sendSuccess(
          req,
          res,
          { registration: formatRegistrationDto(record) },
          dataSourceMode,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  // Stage 9 Rule 13: Explicitly forbid editing or deleting student-submitted registration details
  const forbidImmutableMutation = (_req: Request, _res: Response, next: NextFunction) => {
    next(
      new ForbiddenError(
        'Student-submitted registration details cannot be edited or deleted.',
      ),
    );
  };
  router.put('/:registrationId', requireAuth, forbidImmutableMutation);
  router.patch('/:registrationId', requireAuth, forbidImmutableMutation);
  router.delete('/:registrationId', requireAuth, forbidImmutableMutation);

  // Cancel registration — strictly owner student AND strictly while status === PENDING
  router.post(
    '/:registrationId/cancel',
    requireAuth,
    requireActiveStudent,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const registrationId = req.params.registrationId;
        if (!isValidId(registrationId)) {
          throw new ValidationError('Invalid registration identifier.');
        }

        const existing = await repositories.registrations.findById(registrationId);
        if (!existing) {
          throw new NotFoundError('Registration not found.');
        }
        if (existing.studentUserId !== req.principal!.userId) {
          throw new ForbiddenError('You may only cancel your own event registrations.');
        }
        if (existing.status !== 'PENDING') {
          throw new ConflictError('Only Pending registrations can be cancelled.');
        }

        const cancelledAt = new Date().toISOString();
        const updated = await repositories.registrations.update(registrationId, (current) => ({
          ...current,
          status: 'CANCELLED',
          cancelledAt,
        }));

        if (!updated) {
          throw new NotFoundError('Registration not found.');
        }

        await repositories.auditLogs.append({
          actorUserId: req.principal!.userId,
          actorRole: UserRole.STUDENT,
          action: 'CANCEL_EVENT_REGISTRATION',
          entityType: 'EVENT_REGISTRATION',
          entityId: updated.registrationId,
          summary: `Student cancelled pending registration for ${updated.eventName}.`,
        });

        await repositories.notifications.append({
          recipientUserId: updated.studentUserId,
          title: `Registration cancelled: ${updated.eventName}`,
          message:
            updated.registrationType === 'TEAM'
              ? `Pending registration for team "${updated.teamName}" was cancelled.`
              : `Your pending registration for ${updated.eventName} was cancelled.`,
          eventId: updated.eventId,
          decision: 'INFO',
          category: 'REGISTRATION_DECISION',
          organisingCollegeName: updated.organisingCollegeName,
          dedupeKey: `reg-cancelled:${updated.registrationId}`,
        });

        sendSuccess(
          req,
          res,
          {
            message: 'Registration cancelled.',
            registration: formatRegistrationDto(updated),
          },
          dataSourceMode,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  // Stage 9: Home-college select/reject decision (individual OR unified team decision ONLY)
  router.post(
    '/:registrationId/status',
    requireAuth,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const principal = req.principal!;
        const registrationId = req.params.registrationId;
        if (!isValidId(registrationId)) {
          throw new ValidationError('Invalid registration identifier.');
        }

        const body = (req.body ?? {}) as Record<string, unknown>;

        // Strictly reject any attempt to make separate team-member decisions
        if (
          body.memberIndex !== undefined ||
          body.memberId !== undefined ||
          body.memberName !== undefined ||
          body.members !== undefined
        ) {
          throw new ValidationError(
            'Separate team-member selection decisions are not allowed. Teams must be selected or rejected as one unit.',
          );
        }

        const nextStatus =
          typeof body.status === 'string' ? body.status.trim().toUpperCase() : '';
        if (nextStatus !== 'SELECTED' && nextStatus !== 'NOT_SELECTED') {
          throw new ValidationError('Status must be SELECTED or NOT_SELECTED.', {
            status: 'Choose Selected or Not Selected.',
          });
        }

        const note =
          typeof body.note === 'string' && body.note.trim() !== ''
            ? sanitizePlainText(body.note, 400)
            : null;

        const existing = await repositories.registrations.findById(registrationId);
        if (!existing) {
          throw new NotFoundError('Registration not found.');
        }

        // STRICT STAGE 9 RULE: Only an authorised professor/Principal of the student's HOME COLLEGE may review
        const professorCollegeId = getAssignedProfessorCollegeId(principal);
        if (
          !isAuthorisedBranchProfessor(principal) ||
          professorCollegeId !== existing.homeCollegeId
        ) {
          throw new ForbiddenError(
            'Only an authorised professor or Principal of the student’s home college may shortlist this registration.',
          );
        }

        // Block decision changes once the home college has explicitly submitted the final list
        const finalSubmitted = await repositories.finalSubmissions.findByEventAndHomeCollege(
          existing.eventId,
          existing.homeCollegeId,
        );
        if (finalSubmitted) {
          throw new ConflictError(
            'Selection decisions are locked because the final list has already been submitted.',
          );
        }

        if (existing.status === 'CANCELLED') {
          throw new ConflictError('Cannot change selection status of a cancelled registration.');
        }

        const updatedAt = new Date().toISOString();
        const updated = await repositories.registrations.update(registrationId, (current) => ({
          ...current,
          status: nextStatus,
          statusUpdatedAt: updatedAt,
          statusUpdatedByUserId: principal.userId,
          statusUpdatedByName: principal.displayName,
          statusNote: note,
        }));

        if (!updated) {
          throw new NotFoundError('Registration not found.');
        }

        const actorRole = principal.roles[0]?.role ?? UserRole.TEACHER;

        await repositories.auditLogs.append({
          actorUserId: principal.userId,
          actorRole,
          action:
            nextStatus === 'SELECTED'
              ? 'MARK_REGISTRATION_SELECTED'
              : 'MARK_REGISTRATION_NOT_SELECTED',
          entityType: 'EVENT_REGISTRATION',
          entityId: updated.registrationId,
          summary:
            updated.registrationType === 'TEAM'
              ? `Home-college (${updated.homeCollegeName}) unified team decision set to ${nextStatus} for team "${updated.teamName}" (${updated.eventName}).`
              : `Home-college (${updated.homeCollegeName}) decision set to ${nextStatus} for ${updated.eventName}.`,
        });

        const statusLabel = nextStatus === 'SELECTED' ? 'Selected' : 'Not Selected';
        // Stage 12: Strictly notify only updated.studentUserId (for team registrations, the team leader).
        await repositories.notifications.append({
          recipientUserId: updated.studentUserId,
          title: `Registration update (${statusLabel}): ${updated.eventName}`,
          message:
            updated.registrationType === 'TEAM'
              ? `Home-college decision for team "${updated.teamName}" in ${updated.eventName}: ${statusLabel} (unified team outcome).${note ? ` Note: ${note}` : ''}`
              : `Home-college decision for your registration in ${updated.eventName}: ${statusLabel}.${note ? ` Note: ${note}` : ''}`,
          eventId: updated.eventId,
          decision: nextStatus === 'SELECTED' ? 'APPROVE' : 'REJECT',
          category: 'REGISTRATION_DECISION',
          organisingCollegeName: updated.organisingCollegeName,
          dedupeKey: `reg-decision:${updated.registrationId}:${nextStatus}`,
        });

        sendSuccess(
          req,
          res,
          { registration: formatRegistrationDto(updated) },
          dataSourceMode,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
