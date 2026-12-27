/**
 * Shared frontend domain types aligned with approved Stage 0 decisions:
 * - 5 PRD roles (Student, Teacher, Club Representative, Placement Representative, Super Admin)
 * - Release 1 strictly information-only (no event registration types)
 * - Aggregate / anonymised placement outcomes by default
 */

export enum UserRole {
  STUDENT = 'STUDENT',
  TEACHER = 'TEACHER',
  CLUB_REPRESENTATIVE = 'CLUB_REPRESENTATIVE',
  PLACEMENT_REPRESENTATIVE = 'PLACEMENT_REPRESENTATIVE',
  SUPER_ADMIN = 'SUPER_ADMIN',
}

export enum AccountStatus {
  ACTIVE = 'ACTIVE',
  PENDING = 'PENDING',
  REJECTED = 'REJECTED',
  DEACTIVATED = 'DEACTIVATED',
}

export enum InvitationStatus {
  UNUSED = 'UNUSED',
  REDEEMED = 'REDEEMED',
  EXPIRED = 'EXPIRED',
  REVOKED = 'REVOKED',
}

export interface RoleAssignment {
  role: UserRole;
  collegeId: string | null;
  categoryScope: string;
  isBranchPrincipal?: boolean;
}

export interface AuthenticatedPrincipal {
  userId: string;
  email: string;
  collegeId: string | null;
  displayName: string;
  accountStatus: AccountStatus;
  roles: RoleAssignment[];
  registrationNumber?: string | null;
  course?: string | null;
  staffId?: string | null;
  isSimulated: boolean;
}

export interface CollegeOption {
  collegeId: string;
  officialName: string;
  shortName: string;
  isSyntheticSample: boolean;
}

export interface ProfessorAccessRequestItem {
  requestId: string;
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  collegeId: string;
  department: string;
  designation: string;
  justification: string;
  status: AccountStatus;
  reviewedByUserId: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  createdAt: string;
  isSyntheticSample: boolean;
}

export enum DataSourceMode {
  MOCK = 'mock',
  DATABASE = 'database',
}

export interface ApiMeta {
  correlationId: string;
  timestamp: string;
  dataSourceMode: DataSourceMode;
  simulated: boolean;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  correlationId: string;
  details?: Record<string, string>;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta: ApiMeta;
}

export interface ApiErrorResponse {
  success: false;
  error: ApiErrorPayload;
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

export interface FrontendModuleDescriptor {
  id: string;
  name: string;
  apiPrefix: string;
  responsibility: string;
  stageStatus: 'FOUNDATION_ONLY';
}
