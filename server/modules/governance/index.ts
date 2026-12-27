/**
 * Governance Routers — Single-College 4-Role Prototype (NO DATABASE).
 *
 * Strictly enforced server-side permissions:
 * 1. Main Admin (`SUPER_ADMIN`, private `/admin-access` portal):
 *    - Overview, User Management (NO permanent student delete — 403!), Role Management,
 *      Analytics, Simulated System Monitoring, Simulated Error Logs, Activity/Audit Logs, Platform Settings.
 *    - Issue one-time Principal activation credential.
 * 2. Principal (`TEACHER` with `isBranchPrincipal: true`):
 *    - Dashboard summary, single-use Professor invitation code generation & revocation,
 *      Professor account activation/deactivation, Student account View/Update/Deactivate,
 *      and **PERMANENT DELETE** of student accounts (confirmation required; preserves historical registrations!).
 * 3. Professor (`TEACHER` without `isBranchPrincipal`):
 *    - Student account View/Update/Deactivate ONLY (**permanent delete blocked 403!**)
 *    - View own relevant activity log.
 * 4. Student (`STUDENT`):
 *    - Blocked (403) from ALL governance endpoints.
 */

import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type { RepositoryRegistry, UserAccountRecord } from '../../repositories/interfaces.ts';
import { sendSuccess } from '../../shared/api-response.ts';
import {
  requireAuth,
  requireBranchPrincipalOnly,
  requireMainAdmin,
  requirePrincipalOrProfessor,
  type InMemorySessionStore,
} from '../../shared/auth.ts';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../shared/errors.ts';
import {
  AccountStatus,
  CategoryScope,
  ContentStatus,
  DataSourceMode,
  UserRole,
  type RoleAssignment,
} from '../../shared/types.ts';
import { isNonEmptyString, isValidId } from '../../shared/validation.ts';
import { SINGLE_COLLEGE_ID } from '../../repositories/mock/mock-data.ts';

export interface RolePermissionMatrixRow {
  roleKey: string;
  label: string;
  onboarding: string;
  usersAndRoles: string;
  studentManagement: string;
  contentAndPlacements: string;
  monitoringAndSettings: string;
}

export const ROLE_PERMISSION_MATRIX: readonly RolePermissionMatrixRow[] = [
  {
    roleKey: 'MAIN_ADMIN',
    label: 'Main Admin',
    onboarding: 'Privately provisioned; private /admin-access route only',
    usersAndRoles: 'Manage accounts, roles & Principal activation credentials',
    studentManagement: 'View / Update / Deactivate (NO permanent student delete)',
    contentAndPlacements: 'Platform oversight',
    monitoringAndSettings: 'Analytics, simulated monitoring, error/audit logs & settings',
  },
  {
    roleKey: 'PRINCIPAL',
    label: 'Principal',
    onboarding: 'Activated via Main Admin credential on Professor Sign In',
    usersAndRoles: 'Generate single-use Professor invites & manage Professors',
    studentManagement: 'View / Update / Deactivate / PERMANENT DELETE (Principal only)',
    contentAndPlacements: 'Event approvals, events & placement management',
    monitoringAndSettings: 'No platform-wide monitoring or settings',
  },
  {
    roleKey: 'PROFESSOR',
    label: 'Professor',
    onboarding: 'Single-use Principal invite code + post-code approval',
    usersAndRoles: 'No role or invitation management',
    studentManagement: 'View / Update / Deactivate (NO permanent delete)',
    contentAndPlacements: 'Add/edit events (approval kept separate) & edit placements',
    monitoringAndSettings: 'Own relevant activities only',
  },
  {
    roleKey: 'STUDENT',
    label: 'Student',
    onboarding: 'Self-signup with unique college registration number',
    usersAndRoles: 'Blocked',
    studentManagement: 'Own profile only',
    contentAndPlacements: 'View approved events & all placements (all semesters)',
    monitoringAndSettings: 'Blocked',
  },
];

function sanitizeText(raw: string, maxLength: number): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function getDisplayRoleLabel(account: UserAccountRecord): string {
  if (account.roles.some((r) => r.role === UserRole.SUPER_ADMIN)) return 'Main Admin';
  if (account.roles.some((r) => r.isBranchPrincipal === true)) return 'Principal';
  if (account.roles.some((r) => r.role === UserRole.TEACHER)) return 'Professor';
  return 'Student';
}

function isStudentAccount(account: UserAccountRecord): boolean {
  return account.roles.every((r) => r.role === UserRole.STUDENT);
}

function toSafeUserDto(u: UserAccountRecord) {
  return {
    userId: u.userId,
    email: u.email,
    fullName: u.fullName,
    roleLabel: getDisplayRoleLabel(u),
    accountStatus: u.accountStatus,
    roles: u.roles,
    registrationNumber: u.registrationNumber,
    course: u.course,
    staffId: u.staffId,
    department: u.department,
    designation: u.designation,
    mustSetPassword: Boolean(u.mustSetPassword),
    createdAt: u.createdAt,
    isSyntheticSample: u.isSyntheticSample,
  };
}

function filterByDays<T>(items: T[], getDate: (item: T) => string, rawDays: unknown): T[] {
  if (typeof rawDays !== 'string' || rawDays === 'all') return items;
  const days = Number.parseInt(rawDays, 10);
  if (!Number.isInteger(days) || days <= 0) return items;
  const cutoff = Date.now() - days * 86_400_000;
  return items.filter((item) => {
    const t = new Date(getDate(item)).getTime();
    return Number.isNaN(t) || t >= cutoff;
  });
}

export interface MainAdminRouterOptions {
  mainAdminEnabled?: boolean;
}

export function createMainAdminRouter(
  repositories: RepositoryRegistry,
  sessionStore: InMemorySessionStore,
  dataSourceMode: DataSourceMode,
  options: MainAdminRouterOptions = {},
): Router {
  const router = Router();
  if (options.mainAdminEnabled !== true) {
    router.use((_req: Request, _res: Response, next: NextFunction) => {
      next(new NotFoundError('API route not found.'));
    });
    return router;
  }
  router.use(requireAuth, requireMainAdmin);

  router.get('/overview', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const [accounts, invitations, events, auditLogs, errorLogs, settings] = await Promise.all([
        repositories.identity.listAccounts(),
        repositories.identity.listInvitations(),
        repositories.events.listByCollege(SINGLE_COLLEGE_ID),
        repositories.auditLogs.listRecent(100),
        repositories.errorLogs.list(100),
        repositories.settings.get(),
      ]);

      const students = accounts.filter(isStudentAccount);
      const professors = accounts.filter((a) => getDisplayRoleLabel(a) === 'Professor');
      const principals = accounts.filter((a) => getDisplayRoleLabel(a) === 'Principal');

      sendSuccess(
        req,
        res,
        {
          stats: {
            totalUsers: accounts.length,
            totalStudents: students.length,
            totalProfessors: professors.length,
            totalPrincipals: principals.length,
            activeAccounts: accounts.filter((u) => u.accountStatus === AccountStatus.ACTIVE).length,
            pendingAccounts: accounts.filter((u) => u.accountStatus === AccountStatus.PENDING).length,
            deactivatedAccounts: accounts.filter((u) => u.accountStatus === AccountStatus.DEACTIVATED).length,
            rejectedAccounts: accounts.filter((u) => u.accountStatus === AccountStatus.REJECTED).length,
            invitationsTotal: invitations.length,
            invitationsUnused: invitations.filter((i) => i.status === 'UNUSED').length,
            invitationsRedeemed: invitations.filter((i) => i.status === 'REDEEMED').length,
            invitationsExpired: invitations.filter((i) => i.status === 'EXPIRED').length,
            invitationsRevoked: invitations.filter((i) => i.status === 'REVOKED').length,
            totalEvents: events.length,
            publishedEvents: events.filter((e) => e.publicationStatus === ContentStatus.PUBLISHED).length,
            failedLogins: errorLogs.filter((e) => e.type === 'FAILED_LOGIN').length,
            appErrors: errorLogs.filter((e) => e.type === 'APP_ERROR').length,
            failedOperations: errorLogs.filter((e) => e.type === 'FAILED_OPERATION').length,
            recentAuditCount: auditLogs.length,
          },
          roleMatrix: ROLE_PERMISSION_MATRIX,
          collegeName: settings.collegeName,
          isSyntheticSample: true,
        },
        dataSourceMode,
      );
    } catch (err) {
      next(err);
    }
  });

  // User Management (STRICTLY omits passwordHash & activationCredentialHash)
  router.get('/users', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const accounts = await repositories.identity.listAccounts();
      sendSuccess(
        req,
        res,
        {
          users: accounts.map(toSafeUserDto),
          isSyntheticSample: true,
        },
        dataSourceMode,
      );
    } catch (err) {
      next(err);
    }
  });

  router.patch('/users/:userId', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const principal = req.principal!;
      const userId = req.params.userId;
      if (!isValidId(userId)) throw new ValidationError('Invalid user identifier.');

      const existing = await repositories.identity.findAccountById(userId);
      if (!existing) throw new NotFoundError('User account not found.');

      const body = (req.body ?? {}) as Record<string, unknown>;
      const errors: Record<string, string> = {};

      let nextStatus = existing.accountStatus;
      if (body.accountStatus !== undefined) {
        if (
          typeof body.accountStatus !== 'string' ||
          !Object.values(AccountStatus).includes(body.accountStatus as AccountStatus)
        ) {
          errors.accountStatus = 'Choose ACTIVE, PENDING, REJECTED, or DEACTIVATED.';
        } else {
          nextStatus = body.accountStatus as AccountStatus;
        }
      }

      let nextFullName = existing.fullName;
      if (typeof body.fullName === 'string' && sanitizeText(body.fullName, 120).length >= 2) {
        nextFullName = sanitizeText(body.fullName, 120);
      }

      let nextCourse = existing.course;
      if (typeof body.course === 'string') {
        nextCourse = sanitizeText(body.course, 120) || null;
      }

      let nextRoles: RoleAssignment[] = existing.roles;
      const existingIsMainAdmin = existing.roles.some((r) => r.role === UserRole.SUPER_ADMIN);
      if (typeof body.rolePreset === 'string') {
        if (body.rolePreset === 'MAIN_ADMIN') {
          if (!existingIsMainAdmin) {
            throw new ForbiddenError(
              'Only one Main Admin account is permitted. Assigning the Main Admin role to additional users is disabled.',
            );
          }
          nextRoles = [{ role: UserRole.SUPER_ADMIN, collegeId: null, categoryScope: CategoryScope.PLATFORM_WIDE }];
        } else if (body.rolePreset === 'PRINCIPAL') {
          nextRoles = [
            {
              role: UserRole.TEACHER,
              collegeId: SINGLE_COLLEGE_ID,
              categoryScope: CategoryScope.PLATFORM_WIDE,
              isBranchPrincipal: true,
            },
          ];
        } else if (body.rolePreset === 'PROFESSOR') {
          nextRoles = [{ role: UserRole.TEACHER, collegeId: SINGLE_COLLEGE_ID, categoryScope: CategoryScope.PLATFORM_WIDE }];
        } else if (body.rolePreset === 'STUDENT') {
          nextRoles = [{ role: UserRole.STUDENT, collegeId: SINGLE_COLLEGE_ID, categoryScope: CategoryScope.PLATFORM_WIDE }];
        } else {
          errors.rolePreset = 'Choose MAIN_ADMIN, PRINCIPAL, PROFESSOR, or STUDENT.';
        }
      }

      if (existingIsMainAdmin && !nextRoles.some((r) => r.role === UserRole.SUPER_ADMIN)) {
        errors.rolePreset = 'The Main Admin role cannot be removed from the primary Main Admin account.';
      }
      if (userId === principal.userId) {
        if (nextStatus !== AccountStatus.ACTIVE) {
          errors.accountStatus = 'Main Admin cannot deactivate their own account.';
        }
        if (!nextRoles.some((r) => r.role === UserRole.SUPER_ADMIN)) {
          errors.rolePreset = 'Main Admin cannot remove their own Main Admin role.';
        }
      }

      if (Object.keys(errors).length > 0) {
        throw new ValidationError('Please correct the highlighted user fields.', errors);
      }

      const updated = await repositories.identity.updateAccountAccess(userId, (current) => ({
        ...current,
        fullName: nextFullName,
        course: nextCourse,
        accountStatus: nextStatus,
        roles: nextRoles,
      }));

      sessionStore.revokeByUserId(userId);

      await repositories.auditLogs.append({
        actorUserId: principal.userId,
        actorRole: UserRole.SUPER_ADMIN,
        action: 'UPDATE_USER_ACCOUNT',
        entityType: 'USER_ACCOUNT',
        entityId: userId,
        summary: `Main Admin updated ${existing.email} (status=${nextStatus}, role=${getDisplayRoleLabel(updated!)}).`,
      });

      sendSuccess(req, res, { user: toSafeUserDto(updated!), sessionsRevoked: true }, dataSourceMode);
    } catch (err) {
      next(err);
    }
  });

  // Main Admin is EXPLICITLY forbidden from permanently deleting student accounts!
  router.delete('/users/:userId', (_req: Request, _res: Response, next: NextFunction) => {
    next(
      new ForbiddenError(
        'Main Admin does not have permission to permanently delete student accounts. Permanent deletion is restricted exclusively to the Principal.',
      ),
    );
  });

  // Issue one-time Principal activation credential
  router.post('/principals/issue-activation', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const principal = req.principal!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const fullName = typeof body.fullName === 'string' ? sanitizeText(body.fullName, 120) : '';
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (fullName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new ValidationError('Valid Principal full name and official email are required.');
      }

      const activationCode = `KLE-PRIN-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const account = await repositories.identity.issuePrincipalActivation({
        email,
        fullName,
        activationCode,
      });
      sessionStore.revokeByUserId(account.userId);

      await repositories.auditLogs.append({
        actorUserId: principal.userId,
        actorRole: UserRole.SUPER_ADMIN,
        action: 'ISSUE_PRINCIPAL_ACTIVATION',
        entityType: 'USER_ACCOUNT',
        entityId: account.userId,
        summary: `Issued one-time Principal activation credential for ${email}.`,
      });

      sendSuccess(
        req,
        res,
        {
          user: toSafeUserDto(account),
          activationCode,
          note: 'Share this one-time activation credential privately with the Principal. They will activate through Professor Sign In and set a personal password.',
        },
        dataSourceMode,
        201,
      );
    } catch (err) {
      next(err);
    }
  });

  router.get('/invitations', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const invitations = await repositories.identity.listInvitations();
      sendSuccess(req, res, { invitations, isSyntheticSample: true }, dataSourceMode);
    } catch (err) {
      next(err);
    }
  });

  router.get('/analytics', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const [accounts, invitations, events, auditLogs, errorLogs] = await Promise.all([
        repositories.identity.listAccounts(),
        repositories.identity.listInvitations(),
        repositories.events.listByCollege(SINGLE_COLLEGE_ID),
        repositories.auditLogs.listRecent(100),
        repositories.errorLogs.list(100),
      ]);

      const filteredAccounts = filterByDays(accounts, (a) => a.createdAt, req.query.days);
      const filteredInvites = filterByDays(invitations, (i) => i.createdAt, req.query.days);
      const filteredErrors = filterByDays(errorLogs, (e) => e.occurredAt, req.query.days);
      const filteredAudits = filterByDays(auditLogs, (a) => a.createdAt, req.query.days);

      sendSuccess(
        req,
        res,
        {
          isSimulated: true,
          notice: 'Analytics below combine in-memory prototype records with simulated usage snapshots. Not production telemetry.',
          accountsByRole: {
            mainAdmin: accounts.filter((a) => getDisplayRoleLabel(a) === 'Main Admin').length,
            principal: accounts.filter((a) => getDisplayRoleLabel(a) === 'Principal').length,
            professor: accounts.filter((a) => getDisplayRoleLabel(a) === 'Professor').length,
            student: accounts.filter(isStudentAccount).length,
          },
          accountsByStatus: {
            active: accounts.filter((a) => a.accountStatus === AccountStatus.ACTIVE).length,
            pending: accounts.filter((a) => a.accountStatus === AccountStatus.PENDING).length,
            deactivated: accounts.filter((a) => a.accountStatus === AccountStatus.DEACTIVATED).length,
            rejected: accounts.filter((a) => a.accountStatus === AccountStatus.REJECTED).length,
          },
          periodSummary: {
            newAccounts: filteredAccounts.length,
            invitationsGenerated: filteredInvites.length,
            invitationsRedeemed: filteredInvites.filter((i) => i.status === 'REDEEMED').length,
            adminActivities: filteredAudits.length,
            failedLogins: filteredErrors.filter((e) => e.type === 'FAILED_LOGIN').length,
            totalErrors: filteredErrors.length,
          },
          eventActivity: {
            total: events.length,
            published: events.filter((e) => e.publicationStatus === ContentStatus.PUBLISHED).length,
            pendingReview: events.filter((e) => e.publicationStatus === ContentStatus.SUBMITTED).length,
            draft: events.filter((e) => e.publicationStatus === ContentStatus.DRAFT).length,
          },
          simulatedUsage: {
            dailyVisitsMock: 142,
            eventViewsMock: 386,
            placementViewsMock: 214,
            avgSessionMinutesMock: 6.4,
          },
        },
        dataSourceMode,
      );
    } catch (err) {
      next(err);
    }
  });

  router.get('/monitoring', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const errorLogs = await repositories.errorLogs.list(50);
      sendSuccess(
        req,
        res,
        {
          isSimulated: true,
          environmentLabel: 'Simulated Prototype Monitoring (In-Memory Mock Server)',
          overallStatus: 'HEALTHY_PROTOTYPE',
          uptimeSeconds: Math.round(process.uptime()),
          checks: [
            { id: 'auth', name: 'Authentication Service (Mock)', status: 'OK', latencyMs: 12 },
            { id: 'events', name: 'Event Discovery API (Mock)', status: 'OK', latencyMs: 18 },
            { id: 'placements', name: 'Placement API (Mock)', status: 'OK', latencyMs: 15 },
            { id: 'invitations', name: 'Invitation Code Validator (Mock)', status: 'OK', latencyMs: 9 },
            { id: 'database', name: 'Database Connection', status: 'DEFERRED', latencyMs: 0 },
          ],
          recentFailuresCount: errorLogs.length,
          memoryRssMb: Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10,
        },
        dataSourceMode,
      );
    } catch (err) {
      next(err);
    }
  });

  router.get('/error-logs', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const all = await repositories.errorLogs.list(100);
      const typeFilter = typeof req.query.type === 'string' ? req.query.type : 'ALL';
      const byType = typeFilter !== 'ALL' ? all.filter((e) => e.type === typeFilter) : all;
      const filtered = filterByDays(byType, (e) => e.occurredAt, req.query.days);
      sendSuccess(
        req,
        res,
        {
          isSimulated: true,
          notice: 'These logs record simulated prototype events and failed demo operations — not production server incidents.',
          logs: filtered,
        },
        dataSourceMode,
      );
    } catch (err) {
      next(err);
    }
  });

  router.get('/audit-logs', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawLimit = typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : 100;
      const limit = Number.isInteger(rawLimit) ? Math.max(1, Math.min(rawLimit, 100)) : 100;
      const all = await repositories.auditLogs.listRecent(limit);
      const actionFilter = typeof req.query.action === 'string' ? req.query.action : 'ALL';
      const byAction = actionFilter !== 'ALL' ? all.filter((l) => l.action === actionFilter) : all;
      const filtered = filterByDays(byAction, (l) => l.createdAt, req.query.days);
      sendSuccess(req, res, { logs: filtered }, dataSourceMode);
    } catch (err) {
      next(err);
    }
  });

  router.get('/settings', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const settings = await repositories.settings.get();
      sendSuccess(req, res, { settings }, dataSourceMode);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/settings', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const principal = req.principal!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const patch: Record<string, unknown> = {};

      if (typeof body.collegeName === 'string' && sanitizeText(body.collegeName, 120).length >= 2) {
        patch.collegeName = sanitizeText(body.collegeName, 120);
      }
      if (typeof body.allowStudentSignup === 'boolean') {
        patch.allowStudentSignup = body.allowStudentSignup;
      }
      if (typeof body.requirePrincipalApprovalForEvents === 'boolean') {
        patch.requirePrincipalApprovalForEvents = body.requirePrincipalApprovalForEvents;
      }
      if (typeof body.requirePrincipalApprovalAfterInviteCode === 'boolean') {
        patch.requirePrincipalApprovalAfterInviteCode = body.requirePrincipalApprovalAfterInviteCode;
      }
      if (typeof body.invitationExpiryDays === 'number' && Number.isFinite(body.invitationExpiryDays)) {
        patch.invitationExpiryDays = Math.max(1, Math.min(90, Math.round(body.invitationExpiryDays)));
      }
      if (typeof body.maintenanceNotice === 'string') {
        patch.maintenanceNotice = sanitizeText(body.maintenanceNotice, 300);
      }

      const settings = await repositories.settings.update(patch, principal.displayName);
      await repositories.auditLogs.append({
        actorUserId: principal.userId,
        actorRole: UserRole.SUPER_ADMIN,
        action: 'UPDATE_PLATFORM_SETTINGS',
        entityType: 'PLATFORM_SETTINGS',
        entityId: 'global',
        summary: `Updated platform settings by ${principal.displayName}.`,
      });

      sendSuccess(req, res, { settings }, dataSourceMode);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

/**
 * Principal Dashboard Router — Single College.
 * Strictly requires Principal (`isBranchPrincipal: true`, NOT Main Admin, NOT Professor).
 */
export function createPrincipalDashboardRouter(
  repositories: RepositoryRegistry,
  sessionStore: InMemorySessionStore,
  dataSourceMode: DataSourceMode,
): Router {
  const router = Router();
  router.use(requireAuth, requireBranchPrincipalOnly);

  router.get('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const principal = req.principal!;
      const [events, requests, invitations, accounts] = await Promise.all([
        repositories.events.listByCollege(SINGLE_COLLEGE_ID),
        repositories.identity.listProfessorRequests(null),
        repositories.identity.listInvitations(),
        repositories.identity.listAccounts(),
      ]);

      const students = accounts.filter(isStudentAccount);
      const professors = accounts.filter((a) => getDisplayRoleLabel(a) === 'Professor');

      sendSuccess(
        req,
        res,
        {
          principalName: principal.displayName,
          collegeName: 'KLE College',
          eventStats: {
            total: events.length,
            awaitingApproval: events.filter((e) => e.publicationStatus === ContentStatus.SUBMITTED).length,
            pendingEditProposals: events.filter((e) => e.pendingEditProposal?.status === ContentStatus.SUBMITTED).length,
            published: events.filter((e) => e.publicationStatus === ContentStatus.PUBLISHED).length,
          },
          professorStats: {
            active: professors.filter((p) => p.accountStatus === AccountStatus.ACTIVE).length,
            pending: requests.filter((r) => r.status === AccountStatus.PENDING).length,
            deactivated: professors.filter((p) => p.accountStatus === AccountStatus.DEACTIVATED).length,
          },
          studentStats: {
            total: students.length,
            active: students.filter((s) => s.accountStatus === AccountStatus.ACTIVE).length,
            deactivated: students.filter((s) => s.accountStatus === AccountStatus.DEACTIVATED).length,
          },
          invitationStats: {
            total: invitations.length,
            unused: invitations.filter((i) => i.status === 'UNUSED').length,
            redeemed: invitations.filter((i) => i.status === 'REDEEMED').length,
            expired: invitations.filter((i) => i.status === 'EXPIRED').length,
            revoked: invitations.filter((i) => i.status === 'REVOKED').length,
          },
          isSyntheticSample: true,
        },
        dataSourceMode,
      );
    } catch (err) {
      next(err);
    }
  });

  // --- Professor Invitations ---
  router.get('/invitations', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const invitations = await repositories.identity.listInvitations();
      sendSuccess(req, res, { invitations }, dataSourceMode);
    } catch (err) {
      next(err);
    }
  });

  router.post('/invitations', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const principal = req.principal!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const invitedName = typeof body.invitedName === 'string' ? sanitizeText(body.invitedName, 120) : '';
      const invitedEmail = typeof body.invitedEmail === 'string' ? body.invitedEmail.trim().toLowerCase() : '';
      const staffId = typeof body.staffId === 'string' ? sanitizeText(body.staffId, 40) : undefined;

      if (invitedName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invitedEmail)) {
        throw new ValidationError('Provide the Professor’s full name and valid official email.');
      }

      const existing = await repositories.identity.findAccountByEmail(invitedEmail);
      if (existing) {
        throw new ConflictError('An account with this official email already exists.');
      }

      const settings = await repositories.settings.get();
      const expiryDays =
        typeof body.expiryDays === 'number' && Number.isFinite(body.expiryDays)
          ? Math.max(1, Math.min(90, Math.round(body.expiryDays)))
          : settings.invitationExpiryDays;

      const invitation = await repositories.identity.createInvitation({
        invitedName,
        invitedEmail,
        staffId: staffId || undefined,
        createdByUserId: principal.userId,
        createdByName: principal.displayName,
        expiryDays,
      });

      await repositories.auditLogs.append({
        actorUserId: principal.userId,
        actorRole: UserRole.TEACHER,
        action: 'CREATE_PROFESSOR_INVITATION',
        entityType: 'PROFESSOR_INVITATION',
        entityId: invitation.invitationId,
        summary: `Generated single-use invitation ${invitation.code} for ${invitedEmail}.`,
      });

      sendSuccess(req, res, { invitation }, dataSourceMode, 201);
    } catch (err) {
      next(err);
    }
  });

  router.post('/invitations/:invitationId/revoke', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const principal = req.principal!;
      const invitationId = req.params.invitationId;
      if (!isValidId(invitationId)) throw new ValidationError('Invalid invitation ID.');

      const updated = await repositories.identity.revokeInvitation(invitationId);
      if (!updated) throw new NotFoundError('Invitation not found.');

      await repositories.auditLogs.append({
        actorUserId: principal.userId,
        actorRole: UserRole.TEACHER,
        action: 'REVOKE_PROFESSOR_INVITATION',
        entityType: 'PROFESSOR_INVITATION',
        entityId: invitationId,
        summary: `Revoked invitation ${updated.code} (${updated.invitedEmail}).`,
      });

      sendSuccess(req, res, { invitation: updated }, dataSourceMode);
    } catch (err) {
      next(err);
    }
  });

  // --- Professor Account Management ---
  router.get('/professors', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const accounts = await repositories.identity.listAccounts();
      const professors = accounts.filter((a) => getDisplayRoleLabel(a) === 'Professor');
      sendSuccess(req, res, { professors: professors.map(toSafeUserDto) }, dataSourceMode);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/professors/:userId', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const principal = req.principal!;
      const userId = req.params.userId;
      if (!isValidId(userId)) throw new ValidationError('Invalid user ID.');
      const existing = await repositories.identity.findAccountById(userId);
      if (!existing || getDisplayRoleLabel(existing) !== 'Professor') {
        throw new NotFoundError('Professor account not found.');
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const nextStatus =
        body.accountStatus === AccountStatus.ACTIVE ||
        body.accountStatus === AccountStatus.DEACTIVATED
          ? (body.accountStatus as AccountStatus)
          : existing.accountStatus;

      const updated = await repositories.identity.updateAccountAccess(userId, (current) => ({
        ...current,
        accountStatus: nextStatus,
        department:
          typeof body.department === 'string'
            ? sanitizeText(body.department, 120) || current.department
            : current.department,
      }));
      sessionStore.revokeByUserId(userId);

      await repositories.auditLogs.append({
        actorUserId: principal.userId,
        actorRole: UserRole.TEACHER,
        action: nextStatus === AccountStatus.DEACTIVATED ? 'DEACTIVATE_PROFESSOR' : 'UPDATE_PROFESSOR',
        entityType: 'USER_ACCOUNT',
        entityId: userId,
        summary: `Principal updated Professor ${existing.email} (status=${nextStatus}).`,
      });

      sendSuccess(req, res, { professor: toSafeUserDto(updated!) }, dataSourceMode);
    } catch (err) {
      next(err);
    }
  });

  // --- Student Account Management (View, Update, Deactivate, PERMANENT DELETE — Principal ONLY!) ---
  router.get('/students', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const accounts = await repositories.identity.listAccounts();
      const students = accounts.filter(isStudentAccount);
      sendSuccess(req, res, { students: students.map(toSafeUserDto) }, dataSourceMode);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/students/:userId', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const principal = req.principal!;
      const userId = req.params.userId;
      const updated = await handleStudentUpdate(repositories, sessionStore, principal, userId, req.body ?? {});
      sendSuccess(req, res, { student: toSafeUserDto(updated) }, dataSourceMode);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/students/:userId', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const principal = req.principal!;
      const userId = req.params.userId;
      if (!isValidId(userId)) throw new ValidationError('Invalid student user ID.');

      const confirmed =
        req.body?.confirmDelete === true || req.query.confirm === 'true';
      if (!confirmed) {
        throw new ValidationError(
          'Explicit confirmation is required before permanently deleting a student account.',
        );
      }

      const existing = await repositories.identity.findAccountById(userId);
      if (!existing || !isStudentAccount(existing)) {
        throw new NotFoundError('Student account not found.');
      }

      // Check linked historical registrations — DO NOT silently delete them!
      const registrations = await repositories.registrations.listByStudent(userId);
      await repositories.identity.deleteAccountById(userId);
      sessionStore.revokeByUserId(userId);

      await repositories.auditLogs.append({
        actorUserId: principal.userId,
        actorRole: UserRole.TEACHER,
        action: 'PERMANENT_DELETE_STUDENT',
        entityType: 'USER_ACCOUNT',
        entityId: userId,
        summary: `Principal permanently deleted student ${existing.email} (Reg No: ${existing.registrationNumber ?? 'N/A'}). Historical event registrations preserved (${registrations.length}); retention decision required.`,
      });

      sendSuccess(
        req,
        res,
        {
          deletedUserId: userId,
          deletedEmail: existing.email,
          historicalRegistrationsPreserved: registrations.length,
          retentionDecisionRequired: true,
          message:
            registrations.length > 0
              ? `Student account permanently deleted. ${registrations.length} historical event registration(s) were preserved and require a separate retention decision.`
              : 'Student account permanently deleted. Any linked historical records require a separate retention policy decision.',
        },
        dataSourceMode,
      );
    } catch (err) {
      next(err);
    }
  });

  return router;
}

/**
 * Shared student update / deactivate logic used by both Principal and Professor routes.
 */
async function handleStudentUpdate(
  repositories: RepositoryRegistry,
  sessionStore: InMemorySessionStore,
  actor: NonNullable<Request['principal']>,
  userId: string,
  rawBody: unknown,
): Promise<UserAccountRecord> {
  if (!isValidId(userId)) throw new ValidationError('Invalid student user ID.');

  const existing = await repositories.identity.findAccountById(userId);
  if (!existing || !isStudentAccount(existing)) {
    throw new NotFoundError('Student account not found.');
  }

  const body = (rawBody ?? {}) as Record<string, unknown>;
  let nextFullName = existing.fullName;
  if (typeof body.fullName === 'string' && sanitizeText(body.fullName, 120).length >= 2) {
    nextFullName = sanitizeText(body.fullName, 120);
  }
  let nextCourse = existing.course;
  if (typeof body.course === 'string' && sanitizeText(body.course, 120).length >= 2) {
    nextCourse = sanitizeText(body.course, 120);
  }
  let nextRegNo = existing.registrationNumber;
  if (typeof body.registrationNumber === 'string' && sanitizeText(body.registrationNumber, 32).length >= 4) {
    const candidate = sanitizeText(body.registrationNumber, 32).toUpperCase();
    const conflict = await repositories.identity.findAccountByRegistrationNumber(candidate);
    if (conflict && conflict.userId !== userId) {
      throw new ConflictError('Another student account already uses this registration number.');
    }
    nextRegNo = candidate;
  }

  let nextStatus = existing.accountStatus;
  if (body.accountStatus !== undefined) {
    if (body.accountStatus !== AccountStatus.ACTIVE && body.accountStatus !== AccountStatus.DEACTIVATED) {
      throw new ValidationError('Status can only be set to ACTIVE or DEACTIVATED here.');
    }
    nextStatus = body.accountStatus as AccountStatus;
  }

  const updated = await repositories.identity.updateAccountAccess(userId, (current) => ({
    ...current,
    fullName: nextFullName,
    course: nextCourse,
    registrationNumber: nextRegNo,
    accountStatus: nextStatus,
  }));

  if (nextStatus === AccountStatus.DEACTIVATED) {
    sessionStore.revokeByUserId(userId);
  }

  await repositories.auditLogs.append({
    actorUserId: actor.userId,
    actorRole: UserRole.TEACHER,
    action: nextStatus === AccountStatus.DEACTIVATED ? 'DEACTIVATE_STUDENT' : 'UPDATE_STUDENT',
    entityType: 'USER_ACCOUNT',
    entityId: userId,
    summary: `${actor.displayName} updated student ${existing.email} (status=${nextStatus}, course=${nextCourse ?? ''}).`,
  });

  return updated!;
}

/**
 * Professor Student Management & Activity Router.
 * Allows View / Update / Deactivate ONLY. Permanent delete is ALWAYS blocked (403).
 */
export function createProfessorManagementRouter(
  repositories: RepositoryRegistry,
  sessionStore: InMemorySessionStore,
  dataSourceMode: DataSourceMode,
): Router {
  const router = Router();
  router.use(requireAuth, requirePrincipalOrProfessor);

  router.get('/students', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const accounts = await repositories.identity.listAccounts();
      const students = accounts.filter(isStudentAccount);
      sendSuccess(req, res, { students: students.map(toSafeUserDto) }, dataSourceMode);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/students/:userId', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updated = await handleStudentUpdate(
        repositories,
        sessionStore,
        req.principal!,
        req.params.userId,
        req.body ?? {},
      );
      sendSuccess(req, res, { student: toSafeUserDto(updated) }, dataSourceMode);
    } catch (err) {
      next(err);
    }
  });

  // Professors MUST NEVER permanently delete student accounts!
  router.delete('/students/:userId', (_req: Request, _res: Response, next: NextFunction) => {
    next(
      new ForbiddenError(
        'Professors cannot permanently delete student accounts. Permanent deletion is restricted to the Principal.',
      ),
    );
  });

  router.get('/my-activities', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const principal = req.principal!;
      const logs = await repositories.auditLogs.listRecent(100);
      const mine = logs.filter((entry) => entry.actorUserId === principal.userId);
      sendSuccess(req, res, { activities: mine }, dataSourceMode);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

export { isNonEmptyString };
