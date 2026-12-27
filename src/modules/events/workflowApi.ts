/**
 * Frontend API module for Stage 7 Professor Event Management,
 * Principal Event Approval, and Submitter Decision Notifications.
 */

import { apiRequest } from '../../shared/api/client.ts';
import type { EventDisplayCategory } from './api.ts';

export type WorkflowPublicationStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'NEEDS_CORRECTION'
  | 'APPROVED'
  | 'PUBLISHED'
  | 'REJECTED'
  | 'ARCHIVED';

export interface EventProposalChanges {
  category?: 'TECHNICAL' | 'CULTURAL';
  eventType?: string;
  title?: string;
  description?: string;
  startAt?: string;
  endAt?: string | null;
  venue?: string;
  eligibilityText?: string;
  organiserName?: string;
  organiserContact?: string;
  posterUrl?: string | null;
  participationInstructions?: string | null;
  seatInfo?: string | null;
  teamSizeRule?: string | null;
  lifecycleStatus?: string;
}

export interface EventEditProposalDto {
  proposalId: string;
  eventId: string;
  proposedByUserId: string;
  proposedByName: string;
  proposedChanges: EventProposalChanges;
  changeSummary: string;
  isMajorChange: boolean;
  status: 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'NEEDS_CORRECTION';
  submittedAt: string;
  reviewedByUserId: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
}

export interface WorkflowEventDto {
  eventId: string;
  title: string;
  description: string;
  category: 'TECHNICAL' | 'CULTURAL';
  displayCategory: EventDisplayCategory;
  eventType: string;
  hostCollegeId: string;
  hostCollegeName: string;
  startAt: string;
  endAt: string | null;
  venue: string;
  eligibilityText: string;
  organiserName: string;
  organiserContact: string;
  posterUrl: string | null;
  participationInstructions: string | null;
  seatInfo: string | null;
  teamSizeRule: string | null;
  lifecycleStatus: string;
  publicationStatus: WorkflowPublicationStatus;
  lastUpdatedAt: string;
  isSyntheticSample: boolean;
  submittedByUserId: string | null;
  submittedByName: string | null;
  submittedAt: string | null;
  reviewedByUserId: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  approvedAt: string | null;
  pendingEditProposal: EventEditProposalDto | null;
}

export interface EventFormInput {
  title: string;
  displayCategory: EventDisplayCategory;
  eventType: string;
  description: string;
  startAt: string;
  endAt: string;
  venue: string;
  eligibilityText: string;
  organiserName: string;
  organiserContact: string;
  posterUrl: string | null;
  participationInstructions: string;
  seatInfo: string;
  teamSizeRule: string;
  submitForApproval?: boolean;
  changeSummary?: string;
}

export type NotificationCategory =
  | 'EVENT_APPROVED'
  | 'EVENT_DECISION'
  | 'REGISTRATION_DECISION'
  | 'PLACEMENT_UPDATE'
  | 'GENERAL';

export interface UserNotificationDto {
  notificationId: string;
  recipientUserId: string;
  title: string;
  message: string;
  eventId: string | null;
  decision: 'APPROVE' | 'REJECT' | 'NEEDS_CORRECTION' | 'INFO';
  createdAt: string;
  isRead: boolean;
  readAt?: string | null;
  category?: NotificationCategory;
  organisingCollegeName?: string | null;
  driveId?: string | null;
  deliveryStatus?: 'DELIVERED' | 'SKIPPED_DUPLICATE';
}

export async function fetchProfessorEventsApi(): Promise<{
  assignedCollegeId: string;
  assignedCollegeName: string;
  isPrincipal: boolean;
  events: WorkflowEventDto[];
}> {
  const res = await apiRequest<{
    assignedCollegeId: string;
    assignedCollegeName: string;
    isPrincipal: boolean;
    events: WorkflowEventDto[];
  }>('/professor/events');
  if (!res.success) throw new Error(res.error.message);
  return res.data;
}

export async function fetchProfessorEventByIdApi(eventId: string): Promise<WorkflowEventDto> {
  const res = await apiRequest<{ event: WorkflowEventDto }>(
    `/professor/events/${encodeURIComponent(eventId)}`,
  );
  if (!res.success) throw new Error(res.error.message);
  return res.data.event;
}

export async function createProfessorEventApi(input: EventFormInput): Promise<WorkflowEventDto> {
  const res = await apiRequest<{ event: WorkflowEventDto }>('/professor/events', {
    method: 'POST',
    body: input,
  });
  if (!res.success) throw new Error(res.error.message);
  return res.data.event;
}

export async function updateProfessorEventApi(
  eventId: string,
  input: EventFormInput,
): Promise<WorkflowEventDto> {
  const res = await apiRequest<{ event: WorkflowEventDto }>(
    `/professor/events/${encodeURIComponent(eventId)}`,
    {
      method: 'PATCH',
      body: input,
    },
  );
  if (!res.success) throw new Error(res.error.message);
  return res.data.event;
}

export async function proposePublishedEventEditApi(
  eventId: string,
  input: EventFormInput,
): Promise<{ event: WorkflowEventDto; message: string }> {
  const res = await apiRequest<{ event: WorkflowEventDto; message: string }>(
    `/professor/events/${encodeURIComponent(eventId)}/propose-edit`,
    {
      method: 'POST',
      body: input,
    },
  );
  if (!res.success) throw new Error(res.error.message);
  return res.data;
}

export async function uploadEventPosterApi(input: {
  mimeType: string;
  dataBase64: string;
}): Promise<{ posterUrl: string }> {
  const res = await apiRequest<{ posterUrl: string }>('/professor/event-posters', {
    method: 'POST',
    body: input,
  });
  if (!res.success) throw new Error(res.error.message);
  return res.data;
}

export async function fetchPrincipalSubmissionsApi(): Promise<{
  branchCollegeId: string;
  branchCollegeName: string;
  events: WorkflowEventDto[];
}> {
  const res = await apiRequest<{
    branchCollegeId: string;
    branchCollegeName: string;
    events: WorkflowEventDto[];
  }>('/principal/event-submissions');
  if (!res.success) throw new Error(res.error.message);
  return res.data;
}

export async function reviewPrincipalEventApi(
  eventId: string,
  decision: 'APPROVE' | 'REJECT' | 'NEEDS_CORRECTION',
  reviewNote: string,
): Promise<WorkflowEventDto> {
  const res = await apiRequest<{ event: WorkflowEventDto }>(
    `/principal/events/${encodeURIComponent(eventId)}/review`,
    {
      method: 'POST',
      body: { decision, reviewNote },
    },
  );
  if (!res.success) throw new Error(res.error.message);
  return res.data.event;
}

export async function reviewPrincipalProposalApi(
  eventId: string,
  decision: 'APPROVE' | 'REJECT' | 'NEEDS_CORRECTION',
  reviewNote: string,
): Promise<WorkflowEventDto> {
  const res = await apiRequest<{ event: WorkflowEventDto }>(
    `/principal/events/${encodeURIComponent(eventId)}/proposals/review`,
    {
      method: 'POST',
      body: { decision, reviewNote },
    },
  );
  if (!res.success) throw new Error(res.error.message);
  return res.data.event;
}

export async function fetchUserNotificationsApi(): Promise<UserNotificationDto[]> {
  const res = await apiRequest<{ notifications: UserNotificationDto[] }>('/notifications');
  if (!res.success) throw new Error(res.error.message);
  return res.data.notifications;
}

export async function markNotificationReadApi(
  notificationId: string,
): Promise<UserNotificationDto> {
  const res = await apiRequest<{ notification: UserNotificationDto }>(
    `/notifications/${encodeURIComponent(notificationId)}/read`,
    { method: 'PATCH' },
  );
  if (!res.success) throw new Error(res.error.message);
  return res.data.notification;
}

export async function markAllNotificationsReadApi(): Promise<number> {
  const res = await apiRequest<{ updatedCount: number }>('/notifications/read-all', {
    method: 'POST',
  });
  if (!res.success) throw new Error(res.error.message);
  return res.data.updatedCount;
}
