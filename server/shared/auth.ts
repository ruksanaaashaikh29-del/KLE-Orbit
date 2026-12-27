/**
 * Backend authentication, session store, and RBAC/scope enforcement foundations.
 *
 * SECURITY RULES:
 * - Permissions MUST always be enforced on the backend, never only by hiding frontend controls.
 * - Roll numbers / registration numbers are identifiers, NEVER passwords or authentication tokens.
 * - Session tokens are cryptographically random opaque Bearer tokens stored server-side in memory.
 * - Pending or rejected professor accounts MUST NEVER pass approved-professor checks.
 * - Professor access approvals require Main Admin (SUPER_ADMIN) OR the Principal of the applicant's OWN branch.
 */

import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { ServerConfig } from './config.ts';
import { ForbiddenError, UnauthorizedError } from './errors.ts';
import {
  AccountStatus,
  CategoryScope,
  UserRole,
  type AuthenticatedPrincipal,
} from './types.ts';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      principal?: AuthenticatedPrincipal;
      sessionToken?: string;
    }
  }
}

export interface SessionResolver {
  resolve(req: Request): AuthenticatedPrincipal | null;
}

interface StoredSession {
  principal: AuthenticatedPrincipal;
  expiresAtMs: number;
}

export class InMemorySessionStore implements SessionResolver {
  private readonly sessions = new Map<string, StoredSession>();
  private readonly ttlMs: number;

  constructor(ttlMs = 2 * 60 * 60 * 1000) {
    this.ttlMs = ttlMs;
  }

  create(principal: AuthenticatedPrincipal): { token: string; expiresAt: string } {
    const token = crypto.randomBytes(32).toString('base64url');
    const expiresAtMs = Date.now() + this.ttlMs;
    this.sessions.set(token, { principal, expiresAtMs });
    return { token, expiresAt: new Date(expiresAtMs).toISOString() };
  }

  revoke(token: string): void {
    this.sessions.delete(token);
  }

  revokeByUserId(userId: string): void {
    for (const [token, entry] of this.sessions.entries()) {
      if (entry.principal.userId === userId) {
        this.sessions.delete(token);
      }
    }
  }

  resolve(req: Request): AuthenticatedPrincipal | null {
    const header = req.header('authorization');
    if (!header || !header.startsWith('Bearer ')) {
      return null;
    }
    const token = header.slice('Bearer '.length).trim();
    if (!token) {
      return null;
    }
    const entry = this.sessions.get(token);
    if (!entry) {
      return null;
    }
    if (Date.now() > entry.expiresAtMs) {
      this.sessions.delete(token);
      return null;
    }
    req.sessionToken = token;
    return entry.principal;
  }
}

/**
 * Deny-by-default resolver used when no session store is provided.
 */
export function createNullSessionResolver(): SessionResolver {
  return {
    resolve(): AuthenticatedPrincipal | null {
      return null;
    },
  };
}

export function attachPrincipal(_config: ServerConfig, resolver?: SessionResolver) {
  const activeResolver = resolver ?? createNullSessionResolver();

  return (req: Request, _res: Response, next: NextFunction): void => {
    const resolved = activeResolver.resolve(req);
    if (resolved) {
      req.principal = resolved;
    }
    next();
  };
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.principal) {
    next(new UnauthorizedError());
    return;
  }
  next();
}

export function requireRole(allowedRoles: ReadonlyArray<UserRole>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.principal) {
      next(new UnauthorizedError());
      return;
    }

    if (req.principal.accountStatus !== AccountStatus.ACTIVE) {
      next(new ForbiddenError('Your account is not active and cannot access this resource.'));
      return;
    }

    const hasRole = req.principal.roles.some(
      (assignment) =>
        assignment.role === UserRole.SUPER_ADMIN || allowedRoles.includes(assignment.role),
    );
    if (!hasRole) {
      next(new ForbiddenError('Insufficient role permission for this resource.'));
      return;
    }
    next();
  };
}

export function isMainAdmin(principal: AuthenticatedPrincipal): boolean {
  return (
    principal.accountStatus === AccountStatus.ACTIVE &&
    principal.roles.some((assignment) => assignment.role === UserRole.SUPER_ADMIN)
  );
}

/**
 * Strictly requires Main Admin (SUPER_ADMIN). Branch Principals, Placement Officers,
 * and ordinary Teachers are explicitly blocked (403).
 */
export function requireMainAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.principal) {
    next(new UnauthorizedError());
    return;
  }
  if (!isMainAdmin(req.principal)) {
    next(new ForbiddenError('Only the Main Admin may access platform-wide governance controls.'));
    return;
  }
  next();
}

export function getBranchPrincipalCollegeId(principal: AuthenticatedPrincipal): string | null {
  if (principal.accountStatus !== AccountStatus.ACTIVE) {
    return null;
  }
  const assignment = principal.roles.find(
    (item) => item.isBranchPrincipal === true && item.collegeId !== null,
  );
  return assignment?.collegeId ?? null;
}

/**
 * Stage 3 approval rule:
 * Main Admin OR the Principal of the applicant's OWN branch may review professor access requests.
 */
export function canReviewProfessorRequest(
  principal: AuthenticatedPrincipal,
  applicantCollegeId: string,
): boolean {
  if (principal.accountStatus !== AccountStatus.ACTIVE) {
    return false;
  }
  if (isMainAdmin(principal)) {
    return true;
  }
  const branchCollegeId = getBranchPrincipalCollegeId(principal);
  return branchCollegeId !== null && branchCollegeId === applicantCollegeId;
}

export function requireProfessorRequestReviewer(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (!req.principal) {
    next(new UnauthorizedError());
    return;
  }
  if (isMainAdmin(req.principal) || getBranchPrincipalCollegeId(req.principal) !== null) {
    next();
    return;
  }
  next(
    new ForbiddenError(
      'Only Main Admin or a Branch Principal may access professor access requests.',
    ),
  );
}

/**
 * Stage 7 governance rule: Main Admin and Branch Principal are DISTINCT roles.
 * Only a Branch Principal (never Main Admin, never an ordinary professor) may approve branch events.
 */
export function isBranchPrincipalOnly(principal: AuthenticatedPrincipal): boolean {
  return getBranchPrincipalCollegeId(principal) !== null && !isMainAdmin(principal);
}

export function canPrincipalReviewEvent(
  principal: AuthenticatedPrincipal,
  eventHostCollegeId: string,
  submittedByUserId: string | null,
): boolean {
  if (!isBranchPrincipalOnly(principal)) {
    return false;
  }
  if (submittedByUserId && submittedByUserId === principal.userId) {
    return false;
  }
  return getBranchPrincipalCollegeId(principal) === eventHostCollegeId;
}

export function isPrincipalOnly(principal: AuthenticatedPrincipal): boolean {
  return isBranchPrincipalOnly(principal);
}

export function isProfessorAccount(principal: AuthenticatedPrincipal): boolean {
  return (
    principal.accountStatus === AccountStatus.ACTIVE &&
    principal.roles.some((a) => a.role === UserRole.TEACHER) &&
    !isMainAdmin(principal)
  );
}

export function requireBranchPrincipalOnly(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (!req.principal) {
    next(new UnauthorizedError());
    return;
  }
  if (!isBranchPrincipalOnly(req.principal)) {
    next(
      new ForbiddenError(
        'Only the Principal may perform this action. Main Admin, Professors, and Students are not permitted.',
      ),
    );
    return;
  }
  next();
}

export function requirePrincipalOrProfessor(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (!req.principal) {
    next(new UnauthorizedError());
    return;
  }
  if (req.principal.accountStatus !== AccountStatus.ACTIVE) {
    next(new ForbiddenError('Your account is not active.'));
    return;
  }
  if (!isProfessorAccount(req.principal) && !isBranchPrincipalOnly(req.principal)) {
    next(
      new ForbiddenError(
        'Only approved Professor or Principal accounts may access this resource.',
      ),
    );
    return;
  }
  next();
}

export function requireApprovedProfessor(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (!req.principal) {
    next(new UnauthorizedError());
    return;
  }
  if (req.principal.accountStatus !== AccountStatus.ACTIVE) {
    next(
      new ForbiddenError(
        'Pending, rejected, or deactivated accounts cannot access professor features.',
      ),
    );
    return;
  }
  const allowed = req.principal.roles.some((assignment) =>
    [
      UserRole.TEACHER,
      UserRole.CLUB_REPRESENTATIVE,
      UserRole.PLACEMENT_REPRESENTATIVE,
      UserRole.SUPER_ADMIN,
    ].includes(assignment.role),
  );
  if (!allowed) {
    next(new ForbiddenError('Professor access is restricted to approved faculty accounts.'));
    return;
  }
  next();
}

export function hasCategoryAndCollegeScope(
  principal: AuthenticatedPrincipal,
  requiredCategory: CategoryScope,
  targetCollegeId: string | null,
): boolean {
  if (principal.accountStatus !== AccountStatus.ACTIVE) {
    return false;
  }
  return principal.roles.some((assignment) => {
    if (assignment.role === UserRole.SUPER_ADMIN) {
      return true;
    }
    const categoryMatch =
      assignment.categoryScope === CategoryScope.PLATFORM_WIDE ||
      assignment.categoryScope === requiredCategory;
    const collegeMatch =
      targetCollegeId === null ||
      assignment.collegeId === null ||
      assignment.collegeId === targetCollegeId;
    return categoryMatch && collegeMatch;
  });
}

export function requireScope(requiredCategory: CategoryScope) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.principal) {
      next(new UnauthorizedError());
      return;
    }
    const targetCollegeId =
      typeof req.params.collegeId === 'string' ? req.params.collegeId : null;
    if (!hasCategoryAndCollegeScope(req.principal, requiredCategory, targetCollegeId)) {
      next(new ForbiddenError('Access denied outside your assigned college or category scope.'));
      return;
    }
    next();
  };
}
