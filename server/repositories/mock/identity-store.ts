/**
 * In-memory mock Identity, Invitation & Onboarding Store (SIMULATED PROTOTYPE — NO DATABASE).
 *
 * Strictly single-college (`sample-college-a` = KLE College) with 4 user roles:
 * - Main Admin (SUPER_ADMIN) — private access route only
 * - Principal (TEACHER + isBranchPrincipal: true) — shares Professor Sign In
 * - Professor (TEACHER) — single-use Principal invitation code onboarding + post-code approval
 * - Student (STUDENT) — independent signup with unique college registration number
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  AccountStatus,
  CategoryScope,
  UserRole,
  type RoleAssignment,
} from '../../shared/types.ts';
import type {
  IdentityRepository,
  ProfessorAccessRequestRecord,
  ProfessorInvitationRecord,
  UserAccountRecord,
} from '../interfaces.ts';
import { SINGLE_COLLEGE_ID } from './mock-data.ts';

const SCRYPT_KEYLEN = 64;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) {
    return false;
  }
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) {
    return false;
  }
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, expected);
}

/** Synthetic demo password shared only by clearly labelled mock prototype accounts. */
export const MOCK_DEMO_CREDENTIAL = process.env.MOCK_SEED_PASSWORD ?? 'KleMock!2026';
export const MOCK_PRINCIPAL_ACTIVATION_CODE = 'KLE-PRIN-ACT-2026';

function generateInviteCode(): string {
  const token = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `KLE-INV-${token}`;
}

export interface MockIdentityRepositoryOptions {
  /**
   * Optional server-only JSON state file path (outside public/ and dist/) used solely
   * to persist the claimed Main Admin lock & salted password hash across restarts while
   * no production database is connected. NEVER stores plaintext passwords or setup secrets.
   */
  adminBootstrapStatePath?: string;
}

interface PersistedMainAdminState {
  version: 1;
  claimed: true;
  setupCompletedAt: string;
  account: UserAccountRecord;
}

function isUnsafePublicPath(targetPath: string): boolean {
  const resolved = path.resolve(targetPath);
  const publicDir = path.resolve('public');
  const distDir = path.resolve('dist');
  return (
    resolved === publicDir ||
    resolved.startsWith(`${publicDir}${path.sep}`) ||
    resolved === distDir ||
    resolved.startsWith(`${distDir}${path.sep}`)
  );
}

function isValidPersistedAdmin(value: unknown): value is PersistedMainAdminState {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  if (record.version !== 1 || record.claimed !== true) return false;
  if (typeof record.setupCompletedAt !== 'string') return false;
  const acct = record.account;
  if (!acct || typeof acct !== 'object') return false;
  const a = acct as Record<string, unknown>;
  return (
    typeof a.userId === 'string' &&
    typeof a.email === 'string' &&
    typeof a.fullName === 'string' &&
    typeof a.passwordHash === 'string' &&
    a.passwordHash.includes(':') &&
    Array.isArray(a.roles) &&
    a.roles.some((r) => r && typeof r === 'object' && (r as Record<string, unknown>).role === UserRole.SUPER_ADMIN)
  );
}

export function createMockIdentityRepository(
  options: MockIdentityRepositoryOptions = {},
): IdentityRepository {
  const accountsById = new Map<string, UserAccountRecord>();
  const requestById = new Map<string, ProfessorAccessRequestRecord>();
  const invitationsById = new Map<string, ProfessorInvitationRecord>();
  const bootstrapStatePath =
    options.adminBootstrapStatePath && !isUnsafePublicPath(options.adminBootstrapStatePath)
      ? path.resolve(options.adminBootstrapStatePath)
      : null;

  let mainAdminClaimed = false;
  let claimInProgress = false;

  // Restore previously claimed Main Admin (salted hash only) so restarts keep first-time setup disabled.
  if (bootstrapStatePath && fs.existsSync(bootstrapStatePath)) {
    try {
      const raw = fs.readFileSync(bootstrapStatePath, 'utf8');
      const parsed: unknown = JSON.parse(raw);
      if (isValidPersistedAdmin(parsed)) {
        const acct = parsed.account;
        accountsById.set(acct.userId, {
          ...acct,
          email: acct.email.toLowerCase(),
          roles: acct.roles.map((r) => ({ ...r })),
        });
        mainAdminClaimed = true;
      } else {
        // Fail closed if state file exists but is malformed.
        mainAdminClaimed = true;
        console.warn('[kle-connect] Main Admin bootstrap state file is malformed; keeping first-time setup disabled.');
      }
    } catch {
      mainAdminClaimed = true;
      console.warn('[kle-connect] Unable to read Main Admin bootstrap state file; keeping first-time setup disabled.');
    }
  }

  const seedAccount = (
    userId: string,
    email: string,
    fullName: string,
    collegeId: string | null,
    accountStatus: AccountStatus,
    roles: RoleAssignment[],
    extra?: Partial<UserAccountRecord>,
  ) => {
    accountsById.set(userId, {
      userId,
      email: email.toLowerCase(),
      passwordHash: hashPassword(MOCK_DEMO_CREDENTIAL),
      fullName,
      collegeId,
      accountStatus,
      roles,
      course: extra?.course ?? null,
      registrationNumber: extra?.registrationNumber ?? null,
      staffId: extra?.staffId ?? null,
      phone: extra?.phone ?? null,
      department: extra?.department ?? null,
      designation: extra?.designation ?? null,
      activationCredentialHash: extra?.activationCredentialHash ?? null,
      mustSetPassword: extra?.mustSetPassword ?? false,
      isSyntheticSample: true,
      createdAt: extra?.createdAt ?? '2026-12-10T09:00:00.000Z',
    });
  };

  // Intentionally NO pre-seeded Main Admin account.
  // The first and only Main Admin account is created exclusively via the one-time server-protected
  // setup flow (/api/v1/identity/admin-setup) when zero Main Admin accounts exist.

  // --- Active Principal ---
  seedAccount(
    'mock-principal-a',
    'principal.demo@kle-sample.edu',
    'Dr. Suresh Hegde (Demo Principal)',
    SINGLE_COLLEGE_ID,
    AccountStatus.ACTIVE,
    [
      {
        role: UserRole.TEACHER,
        collegeId: SINGLE_COLLEGE_ID,
        categoryScope: CategoryScope.PLATFORM_WIDE,
        isBranchPrincipal: true,
      },
    ],
    { department: 'Administration', designation: 'Principal', staffId: 'KLE-PRN-001' },
  );

  // --- Pending Principal awaiting first-time activation credential ---
  seedAccount(
    'mock-principal-activate',
    'principal.new@kle-sample.edu',
    'Dr. Kavitha Joshi (Pending Activation)',
    SINGLE_COLLEGE_ID,
    AccountStatus.PENDING,
    [
      {
        role: UserRole.TEACHER,
        collegeId: SINGLE_COLLEGE_ID,
        categoryScope: CategoryScope.PLATFORM_WIDE,
        isBranchPrincipal: true,
      },
    ],
    {
      department: 'Administration',
      designation: 'Principal Designate',
      staffId: 'KLE-PRN-002',
      activationCredentialHash: hashPassword(MOCK_PRINCIPAL_ACTIVATION_CODE),
      mustSetPassword: true,
      createdAt: '2026-12-20T10:00:00.000Z',
    },
  );

  // --- Active Professors (can add/edit events AND placement information!) ---
  seedAccount(
    'mock-prof-approved',
    'professor.demo@kle-sample.edu',
    'Prof. Arjun Nair (Demo Professor)',
    SINGLE_COLLEGE_ID,
    AccountStatus.ACTIVE,
    [
      {
        role: UserRole.TEACHER,
        collegeId: SINGLE_COLLEGE_ID,
        categoryScope: CategoryScope.PLATFORM_WIDE,
      },
    ],
    { department: 'Computer Science', designation: 'Assistant Professor', staffId: 'KLE-FAC-101' },
  );

  seedAccount(
    'mock-prof-meera',
    'prof.meera@kle-sample.edu',
    'Prof. Meera Kulkarni',
    SINGLE_COLLEGE_ID,
    AccountStatus.ACTIVE,
    [
      {
        role: UserRole.TEACHER,
        collegeId: SINGLE_COLLEGE_ID,
        categoryScope: CategoryScope.PLATFORM_WIDE,
      },
    ],
    {
      department: 'Information Science',
      designation: 'Associate Professor',
      staffId: 'KLE-FAC-102',
      createdAt: '2026-12-14T11:30:00.000Z',
    },
  );

  // --- Pending Professor (redeemed invite code, awaiting Principal approval) ---
  seedAccount(
    'mock-prof-pending',
    'pending.prof@kle-sample.edu',
    'Prof. Vikram Shetty (Pending Approval)',
    SINGLE_COLLEGE_ID,
    AccountStatus.PENDING,
    [
      {
        role: UserRole.TEACHER,
        collegeId: SINGLE_COLLEGE_ID,
        categoryScope: CategoryScope.PLATFORM_WIDE,
      },
    ],
    {
      department: 'Electronics',
      designation: 'Lecturer',
      staffId: 'KLE-FAC-109',
      createdAt: '2026-12-22T09:15:00.000Z',
    },
  );

  requestById.set('req-sample-prof-1', {
    requestId: 'req-sample-prof-1',
    userId: 'mock-prof-pending',
    fullName: 'Prof. Vikram Shetty (Pending Approval)',
    email: 'pending.prof@kle-sample.edu',
    phone: 'Not supplied',
    collegeId: SINGLE_COLLEGE_ID,
    department: 'Electronics',
    designation: 'Lecturer',
    staffId: 'KLE-FAC-109',
    invitationCode: 'KLE-INV-VIKR05',
    justification: 'Invitation code validated during signup; awaiting Principal final approval.',
    status: AccountStatus.PENDING,
    reviewedByUserId: null,
    reviewedByName: null,
    reviewedAt: null,
    reviewNote: null,
    createdAt: '2026-12-22T09:15:00.000Z',
    isSyntheticSample: true,
  });

  // --- Students (unique registration numbers, including 1 deactivated sample) ---
  seedAccount(
    'mock-student-1',
    'student.demo@kle-sample.edu',
    'Aarav Sharma (Demo Student)',
    SINGLE_COLLEGE_ID,
    AccountStatus.ACTIVE,
    [{ role: UserRole.STUDENT, collegeId: SINGLE_COLLEGE_ID, categoryScope: CategoryScope.PLATFORM_WIDE }],
    { registrationNumber: 'KLE2024CS001', course: 'B.E. Computer Science', phone: '9000000001' },
  );

  seedAccount(
    'mock-student-2',
    'ananya.rao@kle-sample.edu',
    'Ananya Rao',
    SINGLE_COLLEGE_ID,
    AccountStatus.ACTIVE,
    [{ role: UserRole.STUDENT, collegeId: SINGLE_COLLEGE_ID, categoryScope: CategoryScope.PLATFORM_WIDE }],
    {
      registrationNumber: 'KLE2024EC014',
      course: 'B.E. Electronics & Communication',
      phone: '9000000012',
      createdAt: '2026-12-16T08:00:00.000Z',
    },
  );

  seedAccount(
    'mock-student-3',
    'rohan.kulkarni@kle-sample.edu',
    'Rohan Kulkarni',
    SINGLE_COLLEGE_ID,
    AccountStatus.ACTIVE,
    [{ role: UserRole.STUDENT, collegeId: SINGLE_COLLEGE_ID, categoryScope: CategoryScope.PLATFORM_WIDE }],
    {
      registrationNumber: 'KLE2024CS028',
      course: 'B.E. Computer Science',
      phone: '9000000013',
      createdAt: '2026-12-18T14:20:00.000Z',
    },
  );

  seedAccount(
    'mock-student-4',
    'priya.desai@kle-sample.edu',
    'Priya Desai (Deactivated)',
    SINGLE_COLLEGE_ID,
    AccountStatus.DEACTIVATED,
    [{ role: UserRole.STUDENT, collegeId: SINGLE_COLLEGE_ID, categoryScope: CategoryScope.PLATFORM_WIDE }],
    {
      registrationNumber: 'KLE2023ME009',
      course: 'B.E. Mechanical Engineering',
      phone: '9000000014',
      createdAt: '2026-12-11T10:45:00.000Z',
    },
  );

  // --- Seeded Professor Invitations (Unused, Redeemed, Expired, Revoked) ---
  const nowMs = Date.now();
  const seedInvitation = (inv: ProfessorInvitationRecord) => {
    invitationsById.set(inv.invitationId, inv);
  };

  seedInvitation({
    invitationId: 'inv-sample-unused',
    code: 'KLE-INV-ALPHA1',
    invitedName: 'Dr. Rajesh Patil',
    invitedEmail: 'rajesh.patil@kle-sample.edu',
    staffId: 'KLE-FAC-112',
    status: 'UNUSED',
    createdByUserId: 'mock-principal-a',
    createdByName: 'Dr. Suresh Hegde (Demo Principal)',
    createdAt: '2026-12-23T09:00:00.000Z',
    expiresAt: new Date(nowMs + 14 * 86_400_000).toISOString(),
    redeemedByUserId: null,
    redeemedByEmail: null,
    redeemedAt: null,
    isSyntheticSample: true,
  });

  seedInvitation({
    invitationId: 'inv-sample-redeemed',
    code: 'KLE-INV-BETA22',
    invitedName: 'Prof. Meera Kulkarni',
    invitedEmail: 'prof.meera@kle-sample.edu',
    staffId: 'KLE-FAC-102',
    status: 'REDEEMED',
    createdByUserId: 'mock-principal-a',
    createdByName: 'Dr. Suresh Hegde (Demo Principal)',
    createdAt: '2026-12-12T09:00:00.000Z',
    expiresAt: new Date(nowMs + 5 * 86_400_000).toISOString(),
    redeemedByUserId: 'mock-prof-meera',
    redeemedByEmail: 'prof.meera@kle-sample.edu',
    redeemedAt: '2026-12-14T11:30:00.000Z',
    isSyntheticSample: true,
  });

  seedInvitation({
    invitationId: 'inv-sample-expired',
    code: 'KLE-INV-EXP003',
    invitedName: 'Prof. Deepa Naik',
    invitedEmail: 'deepa.naik@kle-sample.edu',
    staffId: 'KLE-FAC-115',
    status: 'EXPIRED',
    createdByUserId: 'mock-principal-a',
    createdByName: 'Dr. Suresh Hegde (Demo Principal)',
    createdAt: '2026-12-01T09:00:00.000Z',
    expiresAt: new Date(nowMs - 7 * 86_400_000).toISOString(),
    redeemedByUserId: null,
    redeemedByEmail: null,
    redeemedAt: null,
    isSyntheticSample: true,
  });

  seedInvitation({
    invitationId: 'inv-sample-revoked',
    code: 'KLE-INV-REV004',
    invitedName: 'Prof. Karthik Bhat',
    invitedEmail: 'karthik.bhat@kle-sample.edu',
    staffId: null,
    status: 'REVOKED',
    createdByUserId: 'mock-principal-a',
    createdByName: 'Dr. Suresh Hegde (Demo Principal)',
    createdAt: '2026-12-15T09:00:00.000Z',
    expiresAt: new Date(nowMs + 10 * 86_400_000).toISOString(),
    redeemedByUserId: null,
    redeemedByEmail: null,
    redeemedAt: null,
    isSyntheticSample: true,
  });

  const refreshInvitationExpiry = (inv: ProfessorInvitationRecord): ProfessorInvitationRecord => {
    if (inv.status === 'UNUSED' && new Date(inv.expiresAt).getTime() < Date.now()) {
      const expired: ProfessorInvitationRecord = { ...inv, status: 'EXPIRED' };
      invitationsById.set(inv.invitationId, expired);
      return expired;
    }
    return { ...inv };
  };

  return {
    async findAccountByEmail(email) {
      const normalized = email.trim().toLowerCase();
      for (const account of accountsById.values()) {
        if (account.email === normalized) {
          return { ...account, roles: account.roles.map((r) => ({ ...r })) };
        }
      }
      return null;
    },
    async findAccountByRegistrationNumber(registrationNumber) {
      const normalized = registrationNumber.trim().toUpperCase();
      if (!normalized) {
        return null;
      }
      for (const account of accountsById.values()) {
        if (account.registrationNumber?.trim().toUpperCase() === normalized) {
          return { ...account, roles: account.roles.map((r) => ({ ...r })) };
        }
      }
      return null;
    },
    async findAccountById(userId) {
      const found = accountsById.get(userId);
      return found ? { ...found, roles: found.roles.map((r) => ({ ...r })) } : null;
    },
    async listAccounts() {
      return Array.from(accountsById.values())
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((account) => ({
          ...account,
          roles: account.roles.map((r) => ({ ...r })),
        }));
    },
    async updateAccountAccess(userId, updater) {
      const existing = accountsById.get(userId);
      if (!existing) {
        return null;
      }
      const next = updater({
        ...existing,
        roles: existing.roles.map((r) => ({ ...r })),
      });
      const stored: UserAccountRecord = {
        ...next,
        passwordHash: existing.passwordHash,
        activationCredentialHash: next.activationCredentialHash ?? existing.activationCredentialHash,
        roles: next.roles.map((r) => ({ ...r })),
      };
      accountsById.set(userId, stored);
      return { ...stored, roles: stored.roles.map((r) => ({ ...r })) };
    },
    async updateAccountPassword(userId, newPassword) {
      const existing = accountsById.get(userId);
      if (!existing) {
        return null;
      }
      const stored: UserAccountRecord = {
        ...existing,
        passwordHash: hashPassword(newPassword),
        activationCredentialHash: null,
        mustSetPassword: false,
        accountStatus: AccountStatus.ACTIVE,
      };
      accountsById.set(userId, stored);
      return { ...stored, roles: stored.roles.map((r) => ({ ...r })) };
    },
    async deleteAccountById(userId) {
      const existing = accountsById.get(userId);
      if (!existing) {
        return null;
      }
      accountsById.delete(userId);
      return { ...existing, roles: existing.roles.map((r) => ({ ...r })) };
    },
    async hasMainAdminAccount() {
      if (mainAdminClaimed) {
        return true;
      }
      for (const account of accountsById.values()) {
        if (account.roles.some((r) => r.role === UserRole.SUPER_ADMIN)) {
          mainAdminClaimed = true;
          return true;
        }
      }
      return false;
    },
    async claimFirstMainAdmin(input) {
      // Synchronous check-and-set mutex prevents concurrent in-process claims.
      if (claimInProgress || mainAdminClaimed) {
        return { created: false, reason: 'ALREADY_CLAIMED' };
      }
      for (const existing of accountsById.values()) {
        if (existing.roles.some((r) => r.role === UserRole.SUPER_ADMIN)) {
          mainAdminClaimed = true;
          return { created: false, reason: 'ALREADY_CLAIMED' };
        }
      }

      claimInProgress = true;
      try {
        const normalizedEmail = input.email.trim().toLowerCase();
        for (const existing of accountsById.values()) {
          if (existing.email === normalizedEmail) {
            return { created: false, reason: 'CONFLICT_EMAIL' };
          }
        }

        const now = new Date().toISOString();
        const userId = `main-admin-${crypto.randomUUID()}`;
        const account: UserAccountRecord = {
          userId,
          email: normalizedEmail,
          passwordHash: hashPassword(input.password),
          fullName: input.fullName.trim(),
          collegeId: null,
          accountStatus: AccountStatus.ACTIVE,
          roles: [
            {
              role: UserRole.SUPER_ADMIN,
              collegeId: null,
              categoryScope: CategoryScope.PLATFORM_WIDE,
            },
          ],
          course: null,
          registrationNumber: null,
          staffId: 'KLE-ADM-001',
          phone: null,
          department: 'Administration',
          designation: 'Main Administrator',
          activationCredentialHash: null,
          mustSetPassword: false,
          isSyntheticSample: false,
          createdAt: now,
        };

        if (bootstrapStatePath) {
          const dir = path.dirname(bootstrapStatePath);
          fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
          const tmpPath = `${bootstrapStatePath}.${crypto.randomUUID()}.tmp`;
          const state: PersistedMainAdminState = {
            version: 1,
            claimed: true,
            setupCompletedAt: now,
            account,
          };
          try {
            fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), {
              encoding: 'utf8',
              mode: 0o600,
              flag: 'wx',
            });
            // Atomic exclusive link guarantees two processes cannot both claim Main Admin.
            fs.linkSync(tmpPath, bootstrapStatePath);
          } catch (err) {
            const code = (err as NodeJS.ErrnoException)?.code;
            if (code === 'EEXIST') {
              mainAdminClaimed = true;
              return { created: false, reason: 'ALREADY_CLAIMED' };
            }
            console.error('[kle-connect] Failed to persist Main Admin bootstrap state:', code ?? 'UNKNOWN');
            return { created: false, reason: 'PERSIST_FAILED' };
          } finally {
            try {
              if (fs.existsSync(tmpPath)) {
                fs.unlinkSync(tmpPath);
              }
            } catch {
              // ignore cleanup errors
            }
          }
        }

        accountsById.set(userId, account);
        mainAdminClaimed = true;
        return {
          created: true,
          account: { ...account, roles: account.roles.map((r) => ({ ...r })) },
        };
      } finally {
        claimInProgress = false;
      }
    },
    async createStudentAccount(input) {
      const userId = `student-${crypto.randomUUID()}`;
      const record: UserAccountRecord = {
        userId,
        email: input.email.trim().toLowerCase(),
        passwordHash: hashPassword(input.password),
        fullName: input.fullName.trim(),
        collegeId: input.collegeId,
        registrationNumber: input.registrationNumber.trim().toUpperCase(),
        course: input.course.trim(),
        phone: input.phone?.trim() || null,
        staffId: null,
        department: null,
        designation: null,
        accountStatus: AccountStatus.ACTIVE,
        roles: [
          {
            role: UserRole.STUDENT,
            collegeId: input.collegeId,
            categoryScope: CategoryScope.PLATFORM_WIDE,
          },
        ],
        isSyntheticSample: true,
        createdAt: new Date().toISOString(),
      };
      accountsById.set(userId, record);
      return record;
    },
    async createProfessorFromInvitation(input) {
      const userId = `prof-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      const account: UserAccountRecord = {
        userId,
        email: input.email.trim().toLowerCase(),
        passwordHash: hashPassword(input.password),
        fullName: input.fullName.trim(),
        collegeId: input.collegeId,
        registrationNumber: null,
        course: null,
        staffId: input.staffId?.trim() || null,
        phone: null,
        department: 'Faculty',
        designation: 'Professor',
        accountStatus: input.initialStatus,
        roles: [
          {
            role: UserRole.TEACHER,
            collegeId: input.collegeId,
            categoryScope: CategoryScope.PLATFORM_WIDE,
          },
        ],
        isSyntheticSample: true,
        createdAt: now,
      };
      accountsById.set(userId, account);

      let request: ProfessorAccessRequestRecord | null = null;
      if (input.initialStatus === AccountStatus.PENDING) {
        const requestId = `req-${crypto.randomUUID()}`;
        request = {
          requestId,
          userId,
          fullName: account.fullName,
          email: account.email,
          phone: 'Not supplied',
          collegeId: input.collegeId,
          department: 'Faculty',
          designation: 'Professor',
          staffId: account.staffId,
          invitationCode: input.invitationCode,
          justification: 'Verified single-use invitation code redeemed during signup; awaiting Principal approval.',
          status: AccountStatus.PENDING,
          reviewedByUserId: null,
          reviewedByName: null,
          reviewedAt: null,
          reviewNote: null,
          createdAt: now,
          isSyntheticSample: true,
        };
        requestById.set(requestId, request);
      }

      return { account, request };
    },
    async createProfessorRequest(input) {
      const userId = `prof-${crypto.randomUUID()}`;
      const requestId = `req-${crypto.randomUUID()}`;
      const now = new Date().toISOString();

      const account: UserAccountRecord = {
        userId,
        email: input.email.trim().toLowerCase(),
        passwordHash: hashPassword(input.password),
        fullName: input.fullName.trim(),
        collegeId: input.collegeId,
        course: null,
        registrationNumber: null,
        staffId: null,
        phone: input.phone.trim(),
        department: input.department.trim(),
        designation: input.designation.trim(),
        accountStatus: AccountStatus.PENDING,
        roles: [
          {
            role: UserRole.TEACHER,
            collegeId: input.collegeId,
            categoryScope: CategoryScope.PLATFORM_WIDE,
          },
        ],
        isSyntheticSample: true,
        createdAt: now,
      };
      accountsById.set(userId, account);

      const request: ProfessorAccessRequestRecord = {
        requestId,
        userId,
        fullName: account.fullName,
        email: account.email,
        phone: input.phone.trim(),
        collegeId: input.collegeId,
        department: input.department.trim(),
        designation: input.designation.trim(),
        justification: input.justification.trim(),
        status: AccountStatus.PENDING,
        reviewedByUserId: null,
        reviewedByName: null,
        reviewedAt: null,
        reviewNote: null,
        createdAt: now,
        isSyntheticSample: true,
      };
      requestById.set(requestId, request);
      return request;
    },
    async findProfessorRequestById(requestId) {
      return requestById.get(requestId) ?? null;
    },
    async listProfessorRequests(collegeIdFilter) {
      const list = Array.from(requestById.values());
      const filtered = collegeIdFilter
        ? list.filter((item) => item.collegeId === collegeIdFilter)
        : list;
      return filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async reviewProfessorRequest(input) {
      const existing = requestById.get(input.requestId);
      if (!existing) {
        return null;
      }
      const reviewedAt = new Date().toISOString();
      const nextStatus =
        input.decision === 'APPROVE' ? AccountStatus.ACTIVE : AccountStatus.REJECTED;

      const updated: ProfessorAccessRequestRecord = {
        ...existing,
        status: nextStatus,
        reviewedByUserId: input.reviewerUserId,
        reviewedByName: input.reviewerName,
        reviewedAt,
        reviewNote: input.reviewNote?.trim() || null,
      };
      requestById.set(input.requestId, updated);

      const account = accountsById.get(existing.userId);
      if (account) {
        accountsById.set(existing.userId, {
          ...account,
          accountStatus: nextStatus,
        });
      }
      return updated;
    },
    async issuePrincipalActivation(input) {
      const normalizedEmail = input.email.trim().toLowerCase();
      let existing: UserAccountRecord | undefined;
      if (input.userId) {
        existing = accountsById.get(input.userId);
      }
      if (!existing) {
        existing = Array.from(accountsById.values()).find((a) => a.email === normalizedEmail);
      }
      const activationHash = hashPassword(input.activationCode);
      if (existing) {
        const updated: UserAccountRecord = {
          ...existing,
          fullName: input.fullName.trim() || existing.fullName,
          accountStatus: AccountStatus.PENDING,
          activationCredentialHash: activationHash,
          mustSetPassword: true,
          roles: [
            {
              role: UserRole.TEACHER,
              collegeId: SINGLE_COLLEGE_ID,
              categoryScope: CategoryScope.PLATFORM_WIDE,
              isBranchPrincipal: true,
            },
          ],
        };
        accountsById.set(existing.userId, updated);
        return { ...updated, roles: updated.roles.map((r) => ({ ...r })) };
      }

      const userId = `principal-${crypto.randomUUID()}`;
      const record: UserAccountRecord = {
        userId,
        email: normalizedEmail,
        passwordHash: hashPassword(crypto.randomBytes(16).toString('hex')),
        fullName: input.fullName.trim(),
        collegeId: SINGLE_COLLEGE_ID,
        accountStatus: AccountStatus.PENDING,
        roles: [
          {
            role: UserRole.TEACHER,
            collegeId: SINGLE_COLLEGE_ID,
            categoryScope: CategoryScope.PLATFORM_WIDE,
            isBranchPrincipal: true,
          },
        ],
        course: null,
        registrationNumber: null,
        staffId: null,
        phone: null,
        department: 'Administration',
        designation: 'Principal',
        activationCredentialHash: activationHash,
        mustSetPassword: true,
        isSyntheticSample: true,
        createdAt: new Date().toISOString(),
      };
      accountsById.set(userId, record);
      return { ...record, roles: record.roles.map((r) => ({ ...r })) };
    },
    async createInvitation(input) {
      const invitationId = `inv-${crypto.randomUUID()}`;
      const now = new Date();
      const expiresAt = new Date(now.getTime() + Math.max(1, input.expiryDays) * 86_400_000);
      const record: ProfessorInvitationRecord = {
        invitationId,
        code: generateInviteCode(),
        invitedName: input.invitedName.trim(),
        invitedEmail: input.invitedEmail.trim().toLowerCase(),
        staffId: input.staffId?.trim() || null,
        status: 'UNUSED',
        createdByUserId: input.createdByUserId,
        createdByName: input.createdByName,
        createdAt: now.toISOString(),
        expiresAt: expiresAt.toISOString(),
        redeemedByUserId: null,
        redeemedByEmail: null,
        redeemedAt: null,
        isSyntheticSample: true,
      };
      invitationsById.set(invitationId, record);
      return { ...record };
    },
    async listInvitations() {
      return Array.from(invitationsById.values())
        .map(refreshInvitationExpiry)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async findInvitationByCode(code) {
      const normalized = code.trim().toUpperCase();
      for (const inv of invitationsById.values()) {
        if (inv.code.toUpperCase() === normalized) {
          return refreshInvitationExpiry(inv);
        }
      }
      return null;
    },
    async redeemInvitation(input) {
      const normalized = input.code.trim().toUpperCase();
      for (const inv of invitationsById.values()) {
        if (inv.code.toUpperCase() === normalized) {
          const current = refreshInvitationExpiry(inv);
          if (current.status !== 'UNUSED') {
            return null;
          }
          const updated: ProfessorInvitationRecord = {
            ...current,
            status: 'REDEEMED',
            redeemedByUserId: input.userId,
            redeemedByEmail: input.email.trim().toLowerCase(),
            redeemedAt: new Date().toISOString(),
          };
          invitationsById.set(inv.invitationId, updated);
          return { ...updated };
        }
      }
      return null;
    },
    async revokeInvitation(invitationId) {
      const existing = invitationsById.get(invitationId);
      if (!existing) {
        return null;
      }
      const current = refreshInvitationExpiry(existing);
      if (current.status !== 'UNUSED') {
        return current;
      }
      const updated: ProfessorInvitationRecord = { ...current, status: 'REVOKED' };
      invitationsById.set(invitationId, updated);
      return { ...updated };
    },
  };
}
