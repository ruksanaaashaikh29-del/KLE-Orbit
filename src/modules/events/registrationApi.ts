/**
 * Frontend API client for Stage 8 & Stage 9 Event Registration,
 * Home-College Shortlisting, Final List Submission & XLSX/PDF Export (v2.0 Mock Persistence).
 */

import { apiDownloadBlob, apiRequest } from '../../shared/api/client.ts';

export type RegistrationType = 'INDIVIDUAL' | 'TEAM';

export type RegistrationStatus = 'PENDING' | 'SELECTED' | 'NOT_SELECTED' | 'CANCELLED';

export interface TeamMemberPayload {
  fullName: string;
  registerNumber?: string;
  phoneNumber?: string;
  semester?: string;
}

export interface TeamMemberDto {
  fullName: string;
  registerNumber: string | null;
  phoneNumber: string | null;
  semester: number | null;
}

export interface EventRegistrationDto {
  registrationId: string;
  eventId: string;
  eventName: string;
  organisingCollegeId: string;
  organisingCollegeName: string;
  homeCollegeId: string;
  homeCollegeName: string;
  registrationType: RegistrationType;
  fullName: string;
  phoneNumber: string;
  registerNumber: string;
  semester: number;
  teamName: string | null;
  leaderName: string | null;
  leaderPhone: string | null;
  leaderRegisterNumber: string | null;
  leaderSemester: number | null;
  members: TeamMemberDto[];
  teamSelectionUnified: boolean;
  status: RegistrationStatus;
  registeredAt: string;
  cancelledAt: string | null;
  statusUpdatedAt: string | null;
  statusNote: string | null;
  isSyntheticSample: boolean;
}

export interface IndividualRegistrationInput {
  eventId: string;
  registrationType: 'INDIVIDUAL';
  fullName: string;
  phoneNumber: string;
  registerNumber: string;
  semester: number;
}

export interface TeamRegistrationInput {
  eventId: string;
  registrationType: 'TEAM';
  teamName: string;
  leaderName: string;
  leaderPhone: string;
  leaderRegisterNumber: string;
  leaderSemester: number;
  members: TeamMemberPayload[];
}

export type CreateRegistrationInput = IndividualRegistrationInput | TeamRegistrationInput;

export interface HomeReviewEventGroup {
  eventId: string;
  eventName: string;
  organisingCollegeId: string;
  organisingCollegeName: string;
  registrations: EventRegistrationDto[];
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

export interface HomeReviewResponse {
  homeCollegeId: string;
  homeCollegeName: string;
  eventGroups: HomeReviewEventGroup[];
  isSyntheticSample: boolean;
}

export interface FinalListEntryDto {
  registrationId: string;
  homeCollegeId: string;
  homeCollegeName: string;
  registrationType: RegistrationType;
  fullName: string;
  phoneNumber: string;
  registerNumber: string;
  semester: number;
  teamName: string | null;
  leaderName: string | null;
  leaderPhone: string | null;
  leaderRegisterNumber: string | null;
  leaderSemester: number | null;
  members: TeamMemberDto[];
  registeredAt: string;
  status: 'SELECTED';
}

export interface OrganisingEventFinalListDto {
  eventId: string;
  eventName: string;
  organisingCollegeId: string;
  organisingCollegeName: string;
  hasSubmittedFinalList: boolean;
  submittedColleges: Array<{
    homeCollegeId: string;
    homeCollegeName: string;
    submittedByName: string;
    submittedAt: string;
    selectedCount: number;
  }>;
  totalSelectedCount: number;
  selectedEntries: FinalListEntryDto[];
}

export interface OrganisingEventsResponse {
  organisingCollegeId: string;
  organisingCollegeName: string;
  events: OrganisingEventFinalListDto[];
  isSyntheticSample: boolean;
}

export function getRegistrationStatusLabel(status: RegistrationStatus): string {
  switch (status) {
    case 'PENDING':
      return 'Pending';
    case 'SELECTED':
      return 'Selected';
    case 'NOT_SELECTED':
      return 'Not Selected';
    case 'CANCELLED':
      return 'Cancelled';
  }
}

export async function createRegistrationApi(
  input: CreateRegistrationInput,
): Promise<{ message: string; registration: EventRegistrationDto }> {
  const res = await apiRequest<{ message: string; registration: EventRegistrationDto }>(
    '/registrations',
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

export async function fetchMyRegistrationsApi(): Promise<EventRegistrationDto[]> {
  const res = await apiRequest<{ registrations: EventRegistrationDto[] }>('/registrations/mine');
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data.registrations;
}

export async function cancelRegistrationApi(
  registrationId: string,
): Promise<{ message: string; registration: EventRegistrationDto }> {
  const res = await apiRequest<{ message: string; registration: EventRegistrationDto }>(
    `/registrations/${encodeURIComponent(registrationId)}/cancel`,
    {
      method: 'POST',
    },
  );
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data;
}

export async function fetchHomeReviewQueueApi(): Promise<HomeReviewResponse> {
  const res = await apiRequest<HomeReviewResponse>('/registrations/home-review');
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data;
}

export async function decideRegistrationStatusApi(
  registrationId: string,
  status: 'SELECTED' | 'NOT_SELECTED',
  note?: string,
): Promise<EventRegistrationDto> {
  const res = await apiRequest<{ registration: EventRegistrationDto }>(
    `/registrations/${encodeURIComponent(registrationId)}/status`,
    {
      method: 'POST',
      body: { status, note: note?.trim() || undefined },
    },
  );
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data.registration;
}

export async function submitFinalSelectedListApi(eventId: string): Promise<{
  message: string;
  submission: {
    submissionId: string;
    eventId: string;
    eventName: string;
    submittedAt: string;
    submittedByName: string;
    selectedCount: number;
  };
}> {
  const res = await apiRequest<{
    message: string;
    submission: {
      submissionId: string;
      eventId: string;
      eventName: string;
      submittedAt: string;
      submittedByName: string;
      selectedCount: number;
    };
  }>(`/registrations/home-review/events/${encodeURIComponent(eventId)}/submit-final-list`, {
    method: 'POST',
  });
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data;
}

export async function fetchOrganisingFinalListsApi(): Promise<OrganisingEventsResponse> {
  const res = await apiRequest<OrganisingEventsResponse>('/registrations/organising/events');
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data;
}

export async function downloadFinalListExportApi(
  eventId: string,
  format: 'xlsx' | 'pdf',
): Promise<void> {
  const { blob, filename } = await apiDownloadBlob(
    `/registrations/organising/events/${encodeURIComponent(eventId)}/export?format=${format}`,
  );
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}
