/**
 * Frontend API client for Stage 5 Event Discovery & Event Details.
 */

import { apiRequest } from '../../shared/api/client.ts';

export type EventDisplayCategory = 'HACKATHON' | 'TECHNICAL' | 'CULTURAL';
export type EventFilterCategory = 'ALL' | EventDisplayCategory;

export interface EventCollegeOption {
  collegeId: string;
  shortName: string;
  officialName: string;
  isSyntheticSample: boolean;
}

export interface EventSummary {
  eventId: string;
  title: string;
  posterUrl: string | null;
  hostCollegeId: string;
  hostCollegeName: string;
  hostCollegeOfficialName: string;
  venue?: string;
  startAt: string;
  endAt: string | null;
  displayCategory: EventDisplayCategory;
  displayCategoryLabel: string;
  eventType: string;
  eligibilityText: string;
  lifecycleStatus: string;
  isSyntheticSample: boolean;
}

export interface EventDetail {
  eventId: string;
  title: string;
  description: string;
  posterUrl: string | null;
  hostCollegeId: string;
  hostCollegeName: string;
  hostCollegeOfficialName: string;
  venue: string;
  startAt: string;
  endAt: string | null;
  displayCategory: EventDisplayCategory;
  displayCategoryLabel: string;
  eventType: string;
  eligibilityText: string;
  participationInstructions: string | null;
  seatInfo: string | null;
  teamSizeRule: string | null;
  organiserName: string;
  organiserContact: string;
  lifecycleStatus: string;
  lastUpdatedAt: string;
  registrationAvailable: boolean;
  registrationPolicyNote: string;
  isSyntheticSample: boolean;
}

export interface EventsListResponse {
  events: EventSummary[];
  colleges: EventCollegeOption[];
  appliedFilters: {
    category: EventFilterCategory;
    collegeId: string;
  };
  availableCategories: Array<{ value: EventFilterCategory; label: string }>;
  isSyntheticSample: boolean;
}

export async function fetchEventsApi(filters: {
  category?: EventFilterCategory;
  collegeId?: string;
}): Promise<EventsListResponse> {
  const params = new URLSearchParams();
  if (filters.category && filters.category !== 'ALL') {
    params.set('category', filters.category);
  }
  if (filters.collegeId && filters.collegeId !== 'ALL') {
    params.set('collegeId', filters.collegeId);
  }
  const query = params.toString();
  const res = await apiRequest<EventsListResponse>(query ? `/events?${query}` : '/events');
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data;
}

export async function fetchEventDetailApi(eventId: string): Promise<EventDetail> {
  const res = await apiRequest<{ event: EventDetail }>(
    `/events/${encodeURIComponent(eventId)}`,
  );
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data.event;
}
