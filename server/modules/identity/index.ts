/**
 * Identity & Access module — Single-College 4-Role Prototype (NO DATABASE).
 *
 * Roles:
 * - Main Admin (SUPER_ADMIN): private portal `/admin-access` (`portal: 'admin'`) ONLY
 * - Principal (TEACHER + isBranchPrincipal): shared public `/login/professor` (`portal: 'professor'`)
 *   + one-time activation credential flow (`/principals/activate`)
 * - Professor (TEACHER): shared public `/login/professor` + single-use Principal invitation code
 *   signup (`/professors/redeem-invitation`) followed by Principal approval (configurable in settings)
 * - Student (STUDENT): public `/login/student` + direct signup with unique registration number
 */

import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { sendSuccess } from '../../shared/api-response.ts';
import {
  canReviewProfessorRequest,
  isMainAdmin,
  requireApprovedProfessor,
  requireAuth,
  requireProfessorRequestReviewer,
  type InMemorySessionStore,
} from '../../shared/auth.ts';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
  UnauthorizedError,
  ValidationError,
} from '../../shared/errors.ts';
import {
  AccountStatus,
  CategoryScope,
  DataSourceMode,
  UserRole,
  type AuthenticatedPrincipal,
  type ModuleDescriptor,
} from '../../shared/types.ts';
import { isNonEmptyString, isValidId } from '../../shared/validation.ts';
import type { RepositoryRegistry, UserAccountRecord } from '../../repositories/interfaces.ts';
import { verifyPassword } from '../../repositories/mock/identity-store.ts';
import { SINGLE_COLLEGE_ID } from '../../repositories/mock/mock-data.ts';
import type { BackendModuleDefinition } from '../factory.ts';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REG_NO_PATTERN = /^[A-Za-z0-9\-/]{4,32}$/;

function toPrincipal(account: UserAccountRecord): AuthenticatedPrincipal {
  return {
    userId: account.userId,
    email: account.email,
    collegeId: account.collegeId,
    displayName: account.fullName,
    accountStatus: account.accountStatus,
    roles: account.roles,
    registrationNumber: account.registrationNumber,
    course: account.course,
    staffId: account.staffId,
    isSimulated: true,
  };
}

function isStudentOnly(account: UserAccountRecord): boolean {
  return account.roles.every((r) => r.role === UserRole.STUDENT);
}

function isSuperAdminAccount(account: UserAccountRecord): boolean {
  return account.roles.some((r) => r.role === UserRole.SUPER_ADMIN);
}

const IDENTITY_DESCRIPTOR: ModuleDescriptor = {
  id: 'identity',
  name: 'Identity & Access',
  routePrefix: '/api/v1/identity',
  responsibility: 'Authentication, student signup, invitation onboarding, Principal activation, and role checks',
  mustNotOwn: 'Event business rules',
  stageStatus: 'FOUNDATION_ONLY',
  requiresAuth: false,
  requiredRoles: [
    UserRole.STUDENT,
    UserRole.TEACHER,
    UserRole.CLUB_REPRESENTATIVE,
    UserRole.PLACEMENT_REPRESENTATIVE,
    UserRole.SUPER_ADMIN,
  ],
};

function verifySetupSecret(provided: string, expected: string): boolean {
  const providedDigest = crypto.createHash('sha256').update(provided, 'utf8').digest();
  const expectedDigest = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(providedDigest, expectedDigest);
}

export interface IdentityModuleOptions {
  mainAdminEnabled?: boolean;
  firstAdminSetupSecret?: string | null;
}

export function createIdentityModule(
  repositories: RepositoryRegistry,
  sessionStore: InMemorySessionStore,
  dataSourceMode: DataSourceMode,
  options: IdentityModuleOptions = {},
): BackendModuleDefinition {
  const router = Router();
  const mainAdminEnabled = options.mainAdminEnabled === true;
  const firstAdminSetupSecret = options.firstAdminSetupSecret?.trim() || null;

  // Non-sensitive setup availability check for the private /admin-access page.
  // Returns 404 while Main Admin is disabled by server configuration.
  router.get('/admin-setup-status', async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!mainAdminEnabled) {
        throw new NotFoundError('API route not found.');
      }
      const hasMainAdmin = await repositories.identity.hasMainAdminAccount();
      sendSuccess(
        req,
        res,
        {
          setupAvailable: !hasMainAdmin,
          secretConfigured: Boolean(firstAdminSetupSecret),
        },
        dataSourceMode,
      );
    } catch (err) {
      next(err);
    }
  });

  // One-time first Main Admin account creation.
  // Returns 404 while Main Admin is disabled by server configuration.
  router.post('/admin-setup', async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!mainAdminEnabled) {
        throw new NotFoundError('API route not found.');
      }
      const alreadyExists = await repositories.identity.hasMainAdminAccount();
      if (alreadyExists) {
        await repositories.errorLogs.append({
          type: 'FAILED_OPERATION',
          severity: 'HIGH',
          route: '/api/v1/identity/admin-setup',
          message: 'Blocked attempt to run first-time Main Admin setup after setup was permanently disabled.',
          actorEmail: null,
        });
        throw new ConflictError(
          'First-time Main Admin setup is permanently disabled because a Main Admin account already exists.',
        );
      }

      if (!firstAdminSetupSecret) {
        throw new ServiceUnavailableError(
          'First-time Main Admin setup is unavailable until FIRST_ADMIN_SETUP_SECRET is configured in the server environment.',
        );
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const setupSecret = typeof body.setupSecret === 'string' ? body.setupSecret.trim() : '';
      const fullName = body.fullName;
      const email = body.email;
      const password = body.password;
      const confirmPassword = body.confirmPassword;

      const fieldErrors: Record<string, string> = {};
      if (!setupSecret) fieldErrors.setupSecret = 'One-time setup secret is required.';
      if (!isNonEmptyString(fullName, 120) || fullName.trim().length < 2) {
        fieldErrors.fullName = 'Full name is required (at least 2 characters).';
      }
      if (!isNonEmptyString(email, 160) || !EMAIL_PATTERN.test(email.trim())) {
        fieldErrors.email = 'Please enter a valid administrator email address.';
      }
      if (!isNonEmptyString(password, 128) || password.length < 12) {
        fieldErrors.password = 'Administrator password must be at least 12 characters.';
      }
      if (confirmPassword !== undefined && confirmPassword !== password) {
        fieldErrors.confirmPassword = 'Passwords do not match.';
      }
      if (Object.keys(fieldErrors).length > 0) {
        throw new ValidationError('Please correct the highlighted setup fields.', fieldErrors);
      }

      if (!verifySetupSecret(setupSecret, firstAdminSetupSecret)) {
        await repositories.errorLogs.append({
          type: 'FAILED_LOGIN',
          severity: 'HIGH',
          route: '/api/v1/identity/admin-setup',
          message: 'Rejected first-time Main Admin setup attempt with invalid one-time setup secret.',
          actorEmail: (email as string).trim().toLowerCase(),
        });
        throw new ForbiddenError('Invalid one-time setup secret.');
      }

      const claim = await repositories.identity.claimFirstMainAdmin({
        fullName: fullName as string,
        email: email as string,
        password: password as string,
      });

      if (!claim.created) {
        if (claim.reason === 'ALREADY_CLAIMED') {
          await repositories.errorLogs.append({
            type: 'FAILED_OPERATION',
            severity: 'HIGH',
            route: '/api/v1/identity/admin-setup',
            message: 'Blocked concurrent or duplicate first-time Main Admin setup attempt.',
            actorEmail: (email as string).trim().toLowerCase(),
          });
          throw new ConflictError(
            'First-time Main Admin setup has already been completed and is permanently disabled.',
          );
        }
        if (claim.reason === 'CONFLICT_EMAIL') {
          throw new ConflictError('An account with this email address already exists.', {
            email: 'Choose a unique administrator email address.',
          });
        }
        throw new ServiceUnavailableError(
          'Unable to persist the Main Admin setup lock. Setup aborted to protect account exclusivity.',
        );
      }

      const principal = toPrincipal(claim.account);
      const session = sessionStore.create(principal);

      await repositories.auditLogs.append({
        actorUserId: principal.userId,
        actorRole: UserRole.SUPER_ADMIN,
        action: 'FIRST_MAIN_ADMIN_CREATED',
        entityType: 'USER_ACCOUNT',
        entityId: principal.userId,
        summary: `First and only Main Admin account created (${principal.email}). First-time setup is now permanently disabled.`,
      });

      sendSuccess(
        req,
        res,
        {
          user: principal,
          token: session.token,
          expiresAt: session.expiresAt,
          setupDisabled: true,
        },
        dataSourceMode,
        201,
      );
    } catch (err) {
      next(err);
    }
  });

  // Returns the single college entry (kept for API compatibility).
  router.get('/colleges', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const colleges = await repositories.colleges.listActive();
      sendSuccess(
        req,
        res,
        {
          colleges: colleges.map((c) => ({
            collegeId: c.collegeId,
            officialName: c.officialName,
            shortName: c.shortName,
            isSyntheticSample: c.isSyntheticSample,
          })),
        },
        dataSourceMode,
      );
    } catch (err) {
      next(err);
    }
  });

  // Public platform notice/settings needed by login/signup pages (non-sensitive flags only)
  router.get('/public-settings', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const s = await repositories.settings.get();
      sendSuccess(
        req,
        res,
        {
          collegeName: s.collegeName,
          allowStudentSignup: s.allowStudentSignup,
          requirePrincipalApprovalAfterInviteCode: s.requirePrincipalApprovalAfterInviteCode,
          maintenanceNotice: s.maintenanceNotice,
        },
        dataSourceMode,
      );
    } catch (err) {
      next(err);
    }
  });

  // Direct Student Signup — Full name, Unique college registration number, Course, Email, Password.
  router.post('/students/signup', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const settings = await repositories.settings.get();
      if (!settings.allowStudentSignup) {
        throw new ForbiddenError('Student account registration is currently paused by the Main Admin.');
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const fullName = body.fullName;
      const registrationNumber = body.registrationNumber;
      const course = body.course;
      const email = body.email;
      const password = body.password;
      const phone = typeof body.phone === 'string' ? body.phone.trim() : undefined;

      const fieldErrors: Record<string, string> = {};
      if (!isNonEmptyString(fullName, 120)) fieldErrors.fullName = 'Full name is required.';
      if (!isNonEmptyString(registrationNumber, 32) || !REG_NO_PATTERN.test(registrationNumber.trim())) {
        fieldErrors.registrationNumber = 'Enter a valid unique college registration number (4–32 characters).';
      }
      if (!isNonEmptyString(course, 120)) fieldErrors.course = 'Course is required.';
      if (!isNonEmptyString(email, 160) || !EMAIL_PATTERN.test(email.trim())) {
        fieldErrors.email = 'Please enter a valid email address.';
      }
      if (!isNonEmptyString(password, 128) || password.length < 8) {
        fieldErrors.password = 'Password must be at least 8 characters.';
      }
      if (Object.keys(fieldErrors).length > 0) {
        throw new ValidationError('Please correct the highlighted student signup fields.', fieldErrors);
      }

      const existingEmail = await repositories.identity.findAccountByEmail(email as string);
      if (existingEmail) {
        throw new ConflictError('An account with this email address already exists.', {
          email: 'This email is already registered.',
        });
      }

      const existingRegNo = await repositories.identity.findAccountByRegistrationNumber(
        registrationNumber as string,
      );
      if (existingRegNo) {
        throw new ConflictError(
          'This college registration number is already registered. Duplicate registration numbers are not allowed.',
          {
            registrationNumber: 'Registration number already exists.',
          },
        );
      }

      const account = await repositories.identity.createStudentAccount({
        fullName: fullName as string,
        collegeId: SINGLE_COLLEGE_ID,
        registrationNumber: registrationNumber as string,
        course: course as string,
        email: email as string,
        phone,
        password: password as string,
      });

      const principal = toPrincipal(account);
      const session = sessionStore.create(principal);

      await repositories.auditLogs.append({
        actorUserId: principal.userId,
        actorRole: UserRole.STUDENT,
        action: 'STUDENT_SIGNUP',
        entityType: 'USER_ACCOUNT',
        entityId: principal.userId,
        summary: `Student registered: ${principal.email} (Reg No: ${account.registrationNumber}).`,
      });

      sendSuccess(
        req,
        res,
        {
          user: principal,
          token: session.token,
          expiresAt: session.expiresAt,
        },
        dataSourceMode,
        201,
      );
    } catch (err) {
      next(err);
    }
  });

  // Principal first-time activation via Main Admin-issued activation credential (through Professor Sign In)
  router.post('/principals/activate', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const email = body.email;
      const activationCode = body.activationCode;
      const newPassword = body.password;

      const fieldErrors: Record<string, string> = {};
      if (!isNonEmptyString(email, 160) || !EMAIL_PATTERN.test(email.trim())) {
        fieldErrors.email = 'Enter a valid official email address.';
      }
      if (!isNonEmptyString(activationCode, 64)) {
        fieldErrors.activationCode = 'Activation credential is required.';
      }
      if (!isNonEmptyString(newPassword, 128) || newPassword.length < 8) {
        fieldErrors.password = 'Personal password must be at least 8 characters.';
      }
      if (Object.keys(fieldErrors).length > 0) {
        throw new ValidationError('Please correct the highlighted activation fields.', fieldErrors);
      }

      const account = await repositories.identity.findAccountByEmail(email as string);
      const isPrincipalRole = Boolean(account?.roles.some((r) => r.isBranchPrincipal === true));
      if (!account || !isPrincipalRole || !account.activationCredentialHash) {
        await repositories.errorLogs.append({
          type: 'FAILED_OPERATION',
          severity: 'MEDIUM',
          route: '/api/v1/identity/principals/activate',
          message: 'Principal activation attempt failed: account not awaiting activation.',
          actorEmail: String(email).trim().toLowerCase(),
        });
        throw new UnauthorizedError('Invalid email or activation credential.');
      }

      if (!verifyPassword((activationCode as string).trim(), account.activationCredentialHash)) {
        await repositories.errorLogs.append({
          type: 'FAILED_LOGIN',
          severity: 'MEDIUM',
          route: '/api/v1/identity/principals/activate',
          message: 'Principal activation attempt failed: incorrect activation credential.',
          actorEmail: account.email,
        });
        throw new UnauthorizedError('Invalid email or activation credential.');
      }

      const activated = await repositories.identity.updateAccountPassword(account.userId, newPassword as string);
      const principal = toPrincipal(activated!);
      const session = sessionStore.create(principal);

      await repositories.auditLogs.append({
        actorUserId: principal.userId,
        actorRole: UserRole.TEACHER,
        action: 'PRINCIPAL_ACTIVATED',
        entityType: 'USER_ACCOUNT',
        entityId: principal.userId,
        summary: `Principal activated account and set personal password: ${principal.email}.`,
      });

      sendSuccess(
        req,
        res,
        {
          user: principal,
          token: session.token,
          expiresAt: session.expiresAt,
        },
        dataSourceMode,
      );
    } catch (err) {
      next(err);
    }
  });

  // Professor onboarding via single-use Principal invitation code (post-code Principal approval controlled by settings)
  router.post(
    '/professors/redeem-invitation',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const body = (req.body ?? {}) as Record<string, unknown>;
        const fullName = body.fullName;
        const email = body.email;
        const staffId = typeof body.staffId === 'string' ? body.staffId.trim() : undefined;
        const invitationCode = body.invitationCode;
        const password = body.password;

        const fieldErrors: Record<string, string> = {};
        if (!isNonEmptyString(fullName, 120)) fieldErrors.fullName = 'Full name is required.';
        if (!isNonEmptyString(email, 160) || !EMAIL_PATTERN.test(email.trim())) {
          fieldErrors.email = 'Please enter a valid official email address.';
        }
        if (!isNonEmptyString(invitationCode, 64)) {
          fieldErrors.invitationCode = 'Invitation code is required.';
        }
        if (!isNonEmptyString(password, 128) || password.length < 8) {
          fieldErrors.password = 'Personal password must be at least 8 characters.';
        }
        if (Object.keys(fieldErrors).length > 0) {
          throw new ValidationError('Please correct the highlighted fields.', fieldErrors);
        }

        const normalizedEmail = (email as string).trim().toLowerCase();
        const code = (invitationCode as string).trim().toUpperCase();

        const existingAccount = await repositories.identity.findAccountByEmail(normalizedEmail);
        if (existingAccount) {
          throw new ConflictError('An account with this official email already exists.', {
            email: 'This email is already registered.',
          });
        }

        const invitation = await repositories.identity.findInvitationByCode(code);
        if (!invitation) {
          await repositories.errorLogs.append({
            type: 'FAILED_OPERATION',
            severity: 'MEDIUM',
            route: '/api/v1/identity/professors/redeem-invitation',
            message: `Rejected invalid Professor invitation code attempt: ${code}.`,
            actorEmail: normalizedEmail,
          });
          throw new ValidationError('Invitation code was not found.', {
            invitationCode: 'Invalid invitation code.',
          });
        }

        if (invitation.status === 'REDEEMED') {
          await repositories.errorLogs.append({
            type: 'FAILED_OPERATION',
            severity: 'MEDIUM',
            route: '/api/v1/identity/professors/redeem-invitation',
            message: `Blocked reuse of already-redeemed invitation code: ${code}.`,
            actorEmail: normalizedEmail,
          });
          throw new ConflictError('This invitation code has already been redeemed and cannot be reused.', {
            invitationCode: 'Code already redeemed.',
          });
        }
        if (invitation.status === 'EXPIRED') {
          await repositories.errorLogs.append({
            type: 'FAILED_OPERATION',
            severity: 'LOW',
            route: '/api/v1/identity/professors/redeem-invitation',
            message: `Rejected expired invitation code: ${code}.`,
            actorEmail: normalizedEmail,
          });
          throw new ValidationError('This invitation code has expired. Request a new code from the Principal.', {
            invitationCode: 'Code expired.',
          });
        }
        if (invitation.status === 'REVOKED') {
          await repositories.errorLogs.append({
            type: 'FAILED_OPERATION',
            severity: 'MEDIUM',
            route: '/api/v1/identity/professors/redeem-invitation',
            message: `Rejected revoked invitation code: ${code}.`,
            actorEmail: normalizedEmail,
          });
          throw new ValidationError('This invitation code has been revoked by the Principal.', {
            invitationCode: 'Code revoked.',
          });
        }

        if (invitation.invitedEmail.toLowerCase() !== normalizedEmail) {
          await repositories.errorLogs.append({
            type: 'FAILED_OPERATION',
            severity: 'MEDIUM',
            route: '/api/v1/identity/professors/redeem-invitation',
            message: `Invitation email mismatch for code ${code}.`,
            actorEmail: normalizedEmail,
          });
          throw new ValidationError('This invitation code was issued for a different official email address.', {
            email: 'Use the exact official email address invited by the Principal.',
          });
        }

        const settings = await repositories.settings.get();
        const initialStatus = settings.requirePrincipalApprovalAfterInviteCode
          ? AccountStatus.PENDING
          : AccountStatus.ACTIVE;

        const { account, request } = await repositories.identity.createProfessorFromInvitation({
          fullName: fullName as string,
          collegeId: SINGLE_COLLEGE_ID,
          email: normalizedEmail,
          staffId: staffId || invitation.staffId || undefined,
          invitationCode: invitation.code,
          password: password as string,
          initialStatus,
        });

        const redeemed = await repositories.identity.redeemInvitation({
          code: invitation.code,
          userId: account.userId,
          email: normalizedEmail,
        });
        if (!redeemed) {
          await repositories.identity.deleteAccountById(account.userId);
          throw new ConflictError('This invitation code could not be redeemed because it is no longer unused.');
        }

        await repositories.auditLogs.append({
          actorUserId: account.userId,
          actorRole: UserRole.TEACHER,
          action: 'PROFESSOR_INVITATION_REDEEMED',
          entityType: 'PROFESSOR_INVITATION',
          entityId: invitation.invitationId,
          summary: `Invitation ${invitation.code} redeemed by ${normalizedEmail} (status=${initialStatus}).`,
        });

        sendSuccess(
          req,
          res,
          {
            accountStatus: account.accountStatus,
            invitationStatus: redeemed.status,
            requestId: request?.requestId ?? null,
            message:
              initialStatus === AccountStatus.PENDING
                ? 'Invitation code verified and marked Redeemed. Your account is now awaiting final Principal approval before sign-in.'
                : 'Invitation code verified and your Professor account is now active. You may sign in.',
          },
          dataSourceMode,
          201,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  // Legacy route alias kept for compatibility (delegates to PENDING professor request flow)
  router.post(
    '/professors/request-access',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const body = (req.body ?? {}) as Record<string, unknown>;
        const fullName = body.fullName;
        const department = body.department;
        const designation = body.designation;
        const email = body.email;
        const phone = body.phone;
        const password = body.password;
        const justification = body.justification;

        const fieldErrors: Record<string, string> = {};
        if (!isNonEmptyString(fullName, 120)) fieldErrors.fullName = 'Full name is required.';
        if (!isNonEmptyString(department, 120)) fieldErrors.department = 'Department is required.';
        if (!isNonEmptyString(designation, 120)) fieldErrors.designation = 'Designation is required.';
        if (!isNonEmptyString(email, 160) || !EMAIL_PATTERN.test(email.trim())) {
          fieldErrors.email = 'Please enter a valid institutional email address.';
        }
        if (!isNonEmptyString(phone, 20)) fieldErrors.phone = 'Phone is required.';
        if (!isNonEmptyString(password, 128) || password.length < 8) {
          fieldErrors.password = 'Password must be at least 8 characters.';
        }
        if (!isNonEmptyString(justification, 500)) fieldErrors.justification = 'Please provide a brief verification note.';
        if (Object.keys(fieldErrors).length > 0) {
          throw new ValidationError('Please correct the highlighted fields.', fieldErrors);
        }

        const existing = await repositories.identity.findAccountByEmail(email as string);
        if (existing) {
          throw new ConflictError('An account or pending request with this email already exists.');
        }

        const requestRecord = await repositories.identity.createProfessorRequest({
          fullName: fullName as string,
          collegeId: SINGLE_COLLEGE_ID,
          department: department as string,
          designation: designation as string,
          email: email as string,
          phone: phone as string,
          password: password as string,
          justification: justification as string,
        });

        await repositories.auditLogs.append({
          actorUserId: requestRecord.userId,
          actorRole: UserRole.TEACHER,
          action: 'PROFESSOR_ACCESS_REQUESTED',
          entityType: 'PROFESSOR_REQUEST',
          entityId: requestRecord.requestId,
          summary: `Pending professor access request submitted by ${requestRecord.email}.`,
        });

        sendSuccess(
          req,
          res,
          {
            requestId: requestRecord.requestId,
            status: requestRecord.status,
            collegeId: requestRecord.collegeId,
            message: 'Your request is pending Principal approval.',
          },
          dataSourceMode,
          201,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  // Separate portals: 'student' | 'professor' (Principal + Professor) | 'admin' (private Main Admin route)
  router.post('/login', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawPortal = body.portal;
      if (rawPortal === 'admin' && !mainAdminEnabled) {
        throw new NotFoundError('API route not found.');
      }
      const portal: 'student' | 'professor' | 'admin' =
        rawPortal === 'admin' ? 'admin' : rawPortal === 'professor' ? 'professor' : 'student';
      const email = body.email;
      const password = body.password;

      if (!isNonEmptyString(email, 160) || !EMAIL_PATTERN.test(email.trim())) {
        throw new ValidationError('Please enter a valid email address.', {
          email: 'Valid email is required.',
        });
      }
      if (!isNonEmptyString(password, 128)) {
        throw new ValidationError('Password is required.', {
          password: 'Password is required.',
        });
      }

      const normalizedEmail = email.trim().toLowerCase();
      const account = await repositories.identity.findAccountByEmail(normalizedEmail);
      if (!account || !verifyPassword(password as string, account.passwordHash)) {
        await repositories.errorLogs.append({
          type: 'FAILED_LOGIN',
          severity: 'LOW',
          route: `/api/v1/identity/login (${portal})`,
          message: `Failed sign-in attempt (invalid credentials) on ${portal} portal.`,
          actorEmail: normalizedEmail,
        });
        throw new UnauthorizedError('Invalid email or password.');
      }

      if (account.accountStatus === AccountStatus.DEACTIVATED) {
        await repositories.errorLogs.append({
          type: 'FAILED_LOGIN',
          severity: 'MEDIUM',
          route: `/api/v1/identity/login (${portal})`,
          message: 'Blocked sign-in attempt for deactivated account.',
          actorEmail: account.email,
        });
        throw new ForbiddenError(
          'Your account has been deactivated. Please contact the Principal or Main Admin.',
        );
      }

      if (portal === 'student' && !isStudentOnly(account)) {
        throw new ForbiddenError('Please use Professor Sign In for faculty or Principal accounts.');
      }
      if (portal === 'professor' && isStudentOnly(account)) {
        throw new ForbiddenError('Student accounts must sign in using Student Sign In.');
      }
      if (portal === 'professor' && isSuperAdminAccount(account)) {
        throw new ForbiddenError(
          'Main Admin accounts must sign in using the private administrative access route.',
        );
      }
      if (portal === 'admin' && !isSuperAdminAccount(account)) {
        await repositories.errorLogs.append({
          type: 'FAILED_LOGIN',
          severity: 'HIGH',
          route: '/api/v1/identity/login (admin)',
          message: 'Unauthorized non-admin sign-in attempt on private Main Admin route.',
          actorEmail: account.email,
        });
        throw new ForbiddenError('This private access route is restricted to Main Admin accounts only.');
      }

      if (account.accountStatus === AccountStatus.PENDING) {
        if (account.mustSetPassword) {
          throw new ForbiddenError(
            'Your Principal account is awaiting first-time activation. Select "Activate Principal Account" on this page and enter your activation credential.',
          );
        }
        throw new ForbiddenError(
          'Your Professor account is awaiting final approval by the Principal.',
        );
      }
      if (account.accountStatus === AccountStatus.REJECTED) {
        throw new ForbiddenError(
          'Your access request was rejected. You cannot access this portal.',
        );
      }

      const principal = toPrincipal(account);
      const session = sessionStore.create(principal);

      sendSuccess(
        req,
        res,
        {
          user: principal,
          token: session.token,
          expiresAt: session.expiresAt,
        },
        dataSourceMode,
      );
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', (req: Request, res: Response) => {
    if (req.sessionToken) {
      sessionStore.revoke(req.sessionToken);
    }
    sendSuccess(req, res, { signedOut: true }, dataSourceMode);
  });

  router.get('/me', requireAuth, (req: Request, res: Response) => {
    sendSuccess(req, res, { user: req.principal }, dataSourceMode);
  });

  // Backend-protected Student Dashboard data endpoint (includes full student profile)
  router.get(
    '/student-dashboard',
    requireAuth,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const principal = req.principal!;
        if (principal.accountStatus !== AccountStatus.ACTIVE) {
          throw new ForbiddenError('Your account must be active to access the Student Dashboard.');
        }

        const isStudentOrAdmin = principal.roles.some(
          (assignment) =>
            assignment.role === UserRole.STUDENT || assignment.role === UserRole.SUPER_ADMIN,
        );
        if (!isStudentOrAdmin) {
          throw new ForbiddenError('The Student Dashboard is restricted to student accounts.');
        }

        const [account, techEvents, cultEvents, drives] = await Promise.all([
          repositories.identity.findAccountById(principal.userId),
          repositories.events.listPublishedByCategory(CategoryScope.TECHNICAL),
          repositories.events.listPublishedByCategory(CategoryScope.CULTURAL),
          repositories.placements.listPublishedDrives(),
        ]);

        const upcomingEvents = [...techEvents, ...cultEvents]
          .sort((a, b) => a.startAt.localeCompare(b.startAt))
          .map((event) => ({
            eventId: event.eventId,
            category: event.category,
            title: event.title,
            eventType: event.eventType,
            startAt: event.startAt,
            venue: event.venue,
            hostCollegeId: event.hostCollegeId,
            hostCollegeName: 'KLE College',
            lifecycleStatus: event.lifecycleStatus,
            isSyntheticSample: event.isSyntheticSample,
          }));

        const recentPlacements = drives
          .sort((a, b) => b.lastUpdatedAt.localeCompare(a.lastUpdatedAt))
          .map((drive) => ({
            driveId: drive.driveId,
            companyName: drive.companyName,
            roleTitle: drive.roleTitle,
            hostCollegeId: drive.hostCollegeId,
            hostCollegeName: 'KLE College',
            driveStatus: drive.driveStatus,
            stageCount: drive.stages.length,
            lastUpdatedAt: drive.lastUpdatedAt,
            isSyntheticSample: drive.isSyntheticSample,
          }));

        sendSuccess(
          req,
          res,
          {
            student: {
              displayName: account?.fullName ?? principal.displayName,
              email: account?.email ?? principal.email,
              registrationNumber: account?.registrationNumber ?? null,
              course: account?.course ?? null,
              accountStatus: account?.accountStatus ?? principal.accountStatus,
              collegeId: SINGLE_COLLEGE_ID,
              collegeName: 'KLE College',
            },
            upcomingEvents,
            recentPlacements,
            notifications: [],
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
    '/professor-workspace-access',
    requireApprovedProfessor,
    (req: Request, res: Response) => {
      sendSuccess(
        req,
        res,
        {
          authorized: true,
          user: req.principal,
          message: 'Approved faculty access verified on backend.',
        },
        dataSourceMode,
      );
    },
  );

  // List Professor sign-up approval requests (Principal or Main Admin)
  router.get(
    '/professor-requests',
    requireProfessorRequestReviewer,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const requests = await repositories.identity.listProfessorRequests(null);
        sendSuccess(
          req,
          res,
          {
            requests,
            reviewerScope: 'KLE College',
          },
          dataSourceMode,
        );
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/professor-requests/:requestId/review',
    requireProfessorRequestReviewer,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const requestId = req.params.requestId;
        if (!isValidId(requestId)) {
          throw new ValidationError('Invalid request identifier.');
        }

        const body = (req.body ?? {}) as Record<string, unknown>;
        const decision = body.decision;
        const reviewNote = typeof body.reviewNote === 'string' ? body.reviewNote : undefined;

        if (decision !== 'APPROVE' && decision !== 'REJECT') {
          throw new ValidationError('Decision must be APPROVE or REJECT.', {
            decision: 'Choose APPROVE or REJECT.',
          });
        }

        const existing = await repositories.identity.findProfessorRequestById(requestId);
        if (!existing) {
          throw new NotFoundError('Professor approval request not found.');
        }

        const principal = req.principal!;
        if (!canReviewProfessorRequest(principal, existing.collegeId)) {
          throw new ForbiddenError('Only the Principal or Main Admin can review this request.');
        }

        if (existing.status !== AccountStatus.PENDING) {
          throw new ConflictError(`This request has already been reviewed (${existing.status}).`);
        }

        const updated = await repositories.identity.reviewProfessorRequest({
          requestId,
          decision,
          reviewerUserId: principal.userId,
          reviewerName: principal.displayName,
          reviewNote,
        });

        await repositories.auditLogs.append({
          actorUserId: principal.userId,
          actorRole: isMainAdmin(principal) ? UserRole.SUPER_ADMIN : UserRole.TEACHER,
          action: decision === 'APPROVE' ? 'APPROVE_PROFESSOR_REQUEST' : 'REJECT_PROFESSOR_REQUEST',
          entityType: 'PROFESSOR_REQUEST',
          entityId: requestId,
          summary: `${decision} applied to ${existing.email} by ${principal.displayName}.`,
        });

        sendSuccess(req, res, { request: updated }, dataSourceMode);
      } catch (err) {
        next(err);
      }
    },
  );

  return { descriptor: IDENTITY_DESCRIPTOR, router };
}

export const identityModule: BackendModuleDefinition = {
  descriptor: IDENTITY_DESCRIPTOR,
  router: Router(),
};
