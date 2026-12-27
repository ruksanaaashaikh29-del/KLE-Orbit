import { apiRequest } from '../../shared/api/client.ts';
import type { AccountStatus, RoleAssignment } from '../../shared/types/index.ts';

export interface RolePermissionMatrixRow {
  roleKey: string;
  label: string;
  onboarding: string;
  usersAndRoles: string;
  studentManagement: string;
  contentAndPlacements: string;
  monitoringAndSettings: string;
}

export interface ManagedUserDto {
  userId: string;
  email: string;
  fullName: string;
  roleLabel: string;
  accountStatus: AccountStatus;
  roles: RoleAssignment[];
  registrationNumber: string | null;
  course: string | null;
  staffId: string | null;
  department: string | null;
  designation: string | null;
  mustSetPassword: boolean;
  createdAt: string;
  isSyntheticSample: boolean;
}

export interface ProfessorInvitationDto {
  invitationId: string;
  code: string;
  invitedName: string;
  invitedEmail: string;
  staffId: string | null;
  status: 'UNUSED' | 'REDEEMED' | 'EXPIRED' | 'REVOKED';
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
  expiresAt: string;
  redeemedByUserId: string | null;
  redeemedByEmail: string | null;
  redeemedAt: string | null;
  isSyntheticSample: boolean;
}

export interface SimulatedErrorLogDto {
  errorId: string;
  type: 'FAILED_LOGIN' | 'APP_ERROR' | 'FAILED_OPERATION';
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  route: string;
  message: string;
  actorEmail: string | null;
  occurredAt: string;
  isSimulated: boolean;
}

export interface AuditLogDto {
  auditId: string;
  actorUserId: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}

export interface PlatformSettingsDto {
  collegeName: string;
  allowStudentSignup: boolean;
  requirePrincipalApprovalForEvents: boolean;
  requirePrincipalApprovalAfterInviteCode: boolean;
  invitationExpiryDays: number;
  maintenanceNotice: string;
  updatedAt: string;
  updatedByName: string;
}

export interface AdminOverviewResponse {
  stats: {
    totalUsers: number;
    totalStudents: number;
    totalProfessors: number;
    totalPrincipals: number;
    activeAccounts: number;
    pendingAccounts: number;
    deactivatedAccounts: number;
    rejectedAccounts: number;
    invitationsTotal: number;
    invitationsUnused: number;
    invitationsRedeemed: number;
    invitationsExpired: number;
    invitationsRevoked: number;
    totalEvents: number;
    publishedEvents: number;
    failedLogins: number;
    appErrors: number;
    failedOperations: number;
    recentAuditCount: number;
  };
  roleMatrix: RolePermissionMatrixRow[];
  collegeName: string;
  isSyntheticSample: boolean;
}

export interface AdminAnalyticsResponse {
  isSimulated: boolean;
  notice: string;
  accountsByRole: { mainAdmin: number; principal: number; professor: number; student: number };
  accountsByStatus: { active: number; pending: number; deactivated: number; rejected: number };
  periodSummary: {
    newAccounts: number;
    invitationsGenerated: number;
    invitationsRedeemed: number;
    adminActivities: number;
    failedLogins: number;
    totalErrors: number;
  };
  eventActivity: { total: number; published: number; pendingReview: number; draft: number };
  simulatedUsage: {
    dailyVisitsMock: number;
    eventViewsMock: number;
    placementViewsMock: number;
    avgSessionMinutesMock: number;
  };
}

export interface AdminMonitoringResponse {
  isSimulated: boolean;
  environmentLabel: string;
  overallStatus: string;
  uptimeSeconds: number;
  checks: Array<{ id: string; name: string; status: string; latencyMs: number }>;
  recentFailuresCount: number;
  memoryRssMb: number;
}

export interface PrincipalDashboardResponse {
  principalName: string;
  collegeName: string;
  eventStats: {
    total: number;
    awaitingApproval: number;
    pendingEditProposals: number;
    published: number;
  };
  professorStats: { active: number; pending: number; deactivated: number };
  studentStats: { total: number; active: number; deactivated: number };
  invitationStats: {
    total: number;
    unused: number;
    redeemed: number;
    expired: number;
    revoked: number;
  };
  isSyntheticSample: boolean;
}

// --- Main Admin API ---
export async function fetchAdminOverviewApi(): Promise<AdminOverviewResponse> {
  const res = await apiRequest<AdminOverviewResponse>('/admin/overview');
  if (!res.success) throw new Error(res.error.message);
  return res.data;
}

export async function fetchAdminUsersApi(): Promise<ManagedUserDto[]> {
  const res = await apiRequest<{ users: ManagedUserDto[] }>('/admin/users');
  if (!res.success) throw new Error(res.error.message);
  return res.data.users;
}

export async function updateAdminUserApi(
  userId: string,
  payload: {
    accountStatus?: AccountStatus;
    fullName?: string;
    course?: string;
    rolePreset?: 'MAIN_ADMIN' | 'PRINCIPAL' | 'PROFESSOR' | 'STUDENT';
  },
): Promise<ManagedUserDto> {
  const res = await apiRequest<{ user: ManagedUserDto }>(
    `/admin/users/${encodeURIComponent(userId)}`,
    { method: 'PATCH', body: payload },
  );
  if (!res.success) throw new Error(res.error.message);
  return res.data.user;
}

export async function issuePrincipalActivationApi(payload: {
  fullName: string;
  email: string;
}): Promise<{ user: ManagedUserDto; activationCode: string; note: string }> {
  const res = await apiRequest<{ user: ManagedUserDto; activationCode: string; note: string }>(
    '/admin/principals/issue-activation',
    { method: 'POST', body: payload },
  );
  if (!res.success) throw new Error(res.error.message);
  return res.data;
}

export async function fetchAdminInvitationsApi(): Promise<ProfessorInvitationDto[]> {
  const res = await apiRequest<{ invitations: ProfessorInvitationDto[] }>('/admin/invitations');
  if (!res.success) throw new Error(res.error.message);
  return res.data.invitations;
}

export async function fetchAdminAnalyticsApi(days = 'all'): Promise<AdminAnalyticsResponse> {
  const res = await apiRequest<AdminAnalyticsResponse>(`/admin/analytics?days=${encodeURIComponent(days)}`);
  if (!res.success) throw new Error(res.error.message);
  return res.data;
}

export async function fetchAdminMonitoringApi(): Promise<AdminMonitoringResponse> {
  const res = await apiRequest<AdminMonitoringResponse>('/admin/monitoring');
  if (!res.success) throw new Error(res.error.message);
  return res.data;
}

export async function fetchAdminErrorLogsApi(
  type = 'ALL',
  days = 'all',
): Promise<{ notice: string; logs: SimulatedErrorLogDto[] }> {
  const res = await apiRequest<{ notice: string; logs: SimulatedErrorLogDto[] }>(
    `/admin/error-logs?type=${encodeURIComponent(type)}&days=${encodeURIComponent(days)}`,
  );
  if (!res.success) throw new Error(res.error.message);
  return res.data;
}

export async function fetchAdminAuditLogsApi(
  action = 'ALL',
  days = 'all',
): Promise<AuditLogDto[]> {
  const res = await apiRequest<{ logs: AuditLogDto[] }>(
    `/admin/audit-logs?action=${encodeURIComponent(action)}&days=${encodeURIComponent(days)}`,
  );
  if (!res.success) throw new Error(res.error.message);
  return res.data.logs;
}

export async function fetchAdminSettingsApi(): Promise<PlatformSettingsDto> {
  const res = await apiRequest<{ settings: PlatformSettingsDto }>('/admin/settings');
  if (!res.success) throw new Error(res.error.message);
  return res.data.settings;
}

export async function updateAdminSettingsApi(
  patch: Partial<Omit<PlatformSettingsDto, 'updatedAt' | 'updatedByName'>>,
): Promise<PlatformSettingsDto> {
  const res = await apiRequest<{ settings: PlatformSettingsDto }>('/admin/settings', {
    method: 'PATCH',
    body: patch,
  });
  if (!res.success) throw new Error(res.error.message);
  return res.data.settings;
}

// --- Principal API ---
export async function fetchPrincipalDashboardApi(): Promise<PrincipalDashboardResponse> {
  const res = await apiRequest<PrincipalDashboardResponse>('/principal-dashboard');
  if (!res.success) throw new Error(res.error.message);
  return res.data;
}

export async function fetchPrincipalInvitationsApi(): Promise<ProfessorInvitationDto[]> {
  const res = await apiRequest<{ invitations: ProfessorInvitationDto[] }>(
    '/principal-dashboard/invitations',
  );
  if (!res.success) throw new Error(res.error.message);
  return res.data.invitations;
}

export async function createPrincipalInvitationApi(payload: {
  invitedName: string;
  invitedEmail: string;
  staffId?: string;
  expiryDays?: number;
}): Promise<ProfessorInvitationDto> {
  const res = await apiRequest<{ invitation: ProfessorInvitationDto }>(
    '/principal-dashboard/invitations',
    { method: 'POST', body: payload },
  );
  if (!res.success) throw new Error(res.error.message);
  return res.data.invitation;
}

export async function revokePrincipalInvitationApi(
  invitationId: string,
): Promise<ProfessorInvitationDto> {
  const res = await apiRequest<{ invitation: ProfessorInvitationDto }>(
    `/principal-dashboard/invitations/${encodeURIComponent(invitationId)}/revoke`,
    { method: 'POST' },
  );
  if (!res.success) throw new Error(res.error.message);
  return res.data.invitation;
}

export async function fetchPrincipalProfessorsApi(): Promise<ManagedUserDto[]> {
  const res = await apiRequest<{ professors: ManagedUserDto[] }>('/principal-dashboard/professors');
  if (!res.success) throw new Error(res.error.message);
  return res.data.professors;
}

export async function updatePrincipalProfessorApi(
  userId: string,
  payload: { accountStatus?: AccountStatus; department?: string },
): Promise<ManagedUserDto> {
  const res = await apiRequest<{ professor: ManagedUserDto }>(
    `/principal-dashboard/professors/${encodeURIComponent(userId)}`,
    { method: 'PATCH', body: payload },
  );
  if (!res.success) throw new Error(res.error.message);
  return res.data.professor;
}

export async function fetchPrincipalStudentsApi(): Promise<ManagedUserDto[]> {
  const res = await apiRequest<{ students: ManagedUserDto[] }>('/principal-dashboard/students');
  if (!res.success) throw new Error(res.error.message);
  return res.data.students;
}

export async function updatePrincipalStudentApi(
  userId: string,
  payload: {
    fullName?: string;
    course?: string;
    registrationNumber?: string;
    accountStatus?: AccountStatus;
  },
): Promise<ManagedUserDto> {
  const res = await apiRequest<{ student: ManagedUserDto }>(
    `/principal-dashboard/students/${encodeURIComponent(userId)}`,
    { method: 'PATCH', body: payload },
  );
  if (!res.success) throw new Error(res.error.message);
  return res.data.student;
}

export async function deletePrincipalStudentApi(userId: string): Promise<{
  deletedUserId: string;
  deletedEmail: string;
  historicalRegistrationsPreserved: number;
  retentionDecisionRequired: boolean;
  message: string;
}> {
  const res = await apiRequest<{
    deletedUserId: string;
    deletedEmail: string;
    historicalRegistrationsPreserved: number;
    retentionDecisionRequired: boolean;
    message: string;
  }>(`/principal-dashboard/students/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    body: { confirmDelete: true },
  });
  if (!res.success) throw new Error(res.error.message);
  return res.data;
}

// --- Professor API ---
export async function fetchProfessorStudentsApi(): Promise<ManagedUserDto[]> {
  const res = await apiRequest<{ students: ManagedUserDto[] }>('/professor-manage/students');
  if (!res.success) throw new Error(res.error.message);
  return res.data.students;
}

export async function updateProfessorStudentApi(
  userId: string,
  payload: {
    fullName?: string;
    course?: string;
    registrationNumber?: string;
    accountStatus?: AccountStatus;
  },
): Promise<ManagedUserDto> {
  const res = await apiRequest<{ student: ManagedUserDto }>(
    `/professor-manage/students/${encodeURIComponent(userId)}`,
    { method: 'PATCH', body: payload },
  );
  if (!res.success) throw new Error(res.error.message);
  return res.data.student;
}

export async function fetchProfessorActivitiesApi(): Promise<AuditLogDto[]> {
  const res = await apiRequest<{ activities: AuditLogDto[] }>('/professor-manage/my-activities');
  if (!res.success) throw new Error(res.error.message);
  return res.data.activities;
}
