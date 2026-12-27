import { apiRequest } from '../../shared/api/client.ts';
import type {
  AccountStatus,
  AuthenticatedPrincipal,
  CollegeOption,
  ProfessorAccessRequestItem,
} from '../../shared/types/index.ts';

export interface AuthSessionPayload {
  user: AuthenticatedPrincipal;
  token: string;
  expiresAt: string;
}

export interface StudentSignupInput {
  fullName: string;
  registrationNumber: string;
  course: string;
  email: string;
  password: string;
}

export interface ProfessorInviteSignupInput {
  fullName: string;
  email: string;
  staffId?: string;
  invitationCode: string;
  password: string;
}

export interface PrincipalActivationInput {
  email: string;
  activationCode: string;
  password: string;
}

export interface PublicSettingsPayload {
  collegeName: string;
  allowStudentSignup: boolean;
  requirePrincipalApprovalAfterInviteCode: boolean;
  maintenanceNotice: string;
}

export async function fetchPublicSettingsApi(): Promise<PublicSettingsPayload> {
  const res = await apiRequest<PublicSettingsPayload>('/identity/public-settings');
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data;
}

export async function fetchCollegeOptions(): Promise<CollegeOption[]> {
  const res = await apiRequest<{ colleges: CollegeOption[] }>('/identity/colleges');
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data.colleges;
}

export async function signupStudentApi(input: StudentSignupInput): Promise<AuthSessionPayload> {
  const res = await apiRequest<AuthSessionPayload>('/identity/students/signup', {
    method: 'POST',
    body: input,
  });
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data;
}

export async function activatePrincipalApi(
  input: PrincipalActivationInput,
): Promise<AuthSessionPayload> {
  const res = await apiRequest<AuthSessionPayload>('/identity/principals/activate', {
    method: 'POST',
    body: input,
  });
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data;
}

export async function redeemProfessorInvitationApi(input: ProfessorInviteSignupInput): Promise<{
  accountStatus: AccountStatus;
  invitationStatus: string;
  requestId: string | null;
  message: string;
}> {
  const res = await apiRequest<{
    accountStatus: AccountStatus;
    invitationStatus: string;
    requestId: string | null;
    message: string;
  }>('/identity/professors/redeem-invitation', {
    method: 'POST',
    body: input,
  });
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data;
}

export interface AdminSetupStatusPayload {
  setupAvailable: boolean;
  secretConfigured: boolean;
}

export interface FirstMainAdminSetupInput {
  setupSecret: string;
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export async function fetchAdminSetupStatusApi(): Promise<AdminSetupStatusPayload> {
  const res = await apiRequest<AdminSetupStatusPayload>('/identity/admin-setup-status');
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data;
}

export async function setupFirstMainAdminApi(
  input: FirstMainAdminSetupInput,
): Promise<AuthSessionPayload & { setupDisabled: boolean }> {
  const res = await apiRequest<AuthSessionPayload & { setupDisabled: boolean }>(
    '/identity/admin-setup',
    {
      method: 'POST',
      body: input,
    },
  );
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data;
}

export async function loginApi(input: {
  portal: 'student' | 'professor' | 'admin';
  email: string;
  password: string;
}): Promise<AuthSessionPayload> {
  const res = await apiRequest<AuthSessionPayload>('/identity/login', {
    method: 'POST',
    body: input,
  });
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data;
}

export async function logoutApi(): Promise<void> {
  await apiRequest('/identity/logout', { method: 'POST' });
}

export async function fetchCurrentUserApi(): Promise<AuthenticatedPrincipal> {
  const res = await apiRequest<{ user: AuthenticatedPrincipal }>('/identity/me');
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data.user;
}

export async function checkProfessorWorkspaceAccessApi(): Promise<{
  authorized: boolean;
  message: string;
}> {
  const res = await apiRequest<{ authorized: boolean; message: string }>(
    '/identity/professor-workspace-access',
  );
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data;
}

export async function fetchProfessorRequestsApi(): Promise<{
  requests: ProfessorAccessRequestItem[];
  reviewerScope: string | null;
}> {
  const res = await apiRequest<{
    requests: ProfessorAccessRequestItem[];
    reviewerScope: string | null;
  }>('/identity/professor-requests');
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data;
}

export interface StudentDashboardEvent {
  eventId: string;
  category: 'TECHNICAL' | 'CULTURAL';
  title: string;
  eventType: string;
  startAt: string;
  venue: string;
  hostCollegeId: string;
  hostCollegeName: string;
  lifecycleStatus: string;
  isSyntheticSample: boolean;
}

export interface StudentDashboardPlacement {
  driveId: string;
  companyName: string;
  roleTitle: string;
  hostCollegeId: string;
  hostCollegeName: string;
  driveStatus: string;
  stageCount: number;
  lastUpdatedAt: string;
  isSyntheticSample: boolean;
}

export interface StudentDashboardData {
  student: {
    displayName: string;
    email?: string;
    registrationNumber?: string | null;
    course?: string | null;
    accountStatus?: AccountStatus;
    collegeId: string | null;
    collegeName: string | null;
  };
  upcomingEvents: StudentDashboardEvent[];
  recentPlacements: StudentDashboardPlacement[];
  notifications: Array<{ id: string; title: string; message: string; createdAt: string }>;
  isSyntheticSample: boolean;
}

export async function fetchStudentDashboardApi(): Promise<StudentDashboardData> {
  const res = await apiRequest<StudentDashboardData>('/identity/student-dashboard');
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data;
}

export async function reviewProfessorRequestApi(
  requestId: string,
  decision: 'APPROVE' | 'REJECT',
  reviewNote?: string,
): Promise<ProfessorAccessRequestItem> {
  const res = await apiRequest<{ request: ProfessorAccessRequestItem }>(
    `/identity/professor-requests/${encodeURIComponent(requestId)}/review`,
    {
      method: 'POST',
      body: { decision, reviewNote },
    },
  );
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data.request;
}
