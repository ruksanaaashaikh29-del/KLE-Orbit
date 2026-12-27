/**
 * Shared server-side domain types and enumerations aligned with:
 * - 01_Product_Requirements_Document.md (5 PRD roles, Release 1 info-only scope)
 * - 03_Database_Design_Document.md (logical entities & disclosure defaults)
 */

export enum UserRole {
  STUDENT = 'STUDENT',
  TEACHER = 'TEACHER',
  CLUB_REPRESENTATIVE = 'CLUB_REPRESENTATIVE',
  PLACEMENT_REPRESENTATIVE = 'PLACEMENT_REPRESENTATIVE',
  SUPER_ADMIN = 'SUPER_ADMIN',
}

export enum CategoryScope {
  TECHNICAL = 'TECHNICAL',
  CULTURAL = 'CULTURAL',
  PLACEMENT = 'PLACEMENT',
  PLATFORM_WIDE = 'PLATFORM_WIDE',
}

export enum ContentStatus {
  DRAFT = 'DRAFT',
  SUBMITTED = 'SUBMITTED',
  NEEDS_CORRECTION = 'NEEDS_CORRECTION',
  APPROVED = 'APPROVED',
  PUBLISHED = 'PUBLISHED',
  REJECTED = 'REJECTED',
  ARCHIVED = 'ARCHIVED',
}

export enum EventStatus {
  UPCOMING = 'UPCOMING',
  ONGOING = 'ONGOING',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
  POSTPONED = 'POSTPONED',
}

export enum AnnouncementPriority {
  CRITICAL = 'CRITICAL',
  IMPORTANT = 'IMPORTANT',
  GENERAL = 'GENERAL',
}

export enum PlacementStageType {
  PRE_PLACEMENT = 'PRE_PLACEMENT',
  SCREENING_ASSESSMENT = 'SCREENING_ASSESSMENT',
  INTERVIEW = 'INTERVIEW',
  OFFER_OUTCOME = 'OFFER_OUTCOME',
}

export enum OutcomeDisclosureStatus {
  PRIVATE = 'PRIVATE',
  ANONYMISED = 'ANONYMISED',
  APPROVED_NAMED = 'APPROVED_NAMED',
}

export enum DataSourceMode {
  MOCK = 'mock',
  DATABASE = 'database',
}

export enum AuthMode {
  MOCK = 'mock',
  INSTITUTIONAL = 'institutional',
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
  categoryScope: CategoryScope;
  /** True when the user holds branch-level Principal approval authority for collegeId. */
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
  /** Explicitly flags simulated authentication during pre-DB stages. */
  isSimulated: boolean;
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

export interface PaginationParams {
  page: number;
  pageSize: number;
}

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface ModuleDescriptor {
  id: string;
  name: string;
  routePrefix: string;
  responsibility: string;
  mustNotOwn: string;
  stageStatus: 'FOUNDATION_ONLY';
  requiredRoles: UserRole[];
  requiresAuth: boolean;
}
