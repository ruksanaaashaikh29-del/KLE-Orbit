/**
 * Frontend API client for Stage 10 Placements Information & Placement Officer Management.
 */

import { apiRequest } from '../../shared/api/client.ts';

export interface PlacementCollegeOption {
  collegeId: string;
  shortName: string;
  officialName: string;
  isSyntheticSample?: boolean;
}

export interface PlacementStageDto {
  stageId: string;
  stageOrder: number;
  stageType: 'PRE_PLACEMENT' | 'SCREENING_ASSESSMENT' | 'INTERVIEW' | 'OFFER_OUTCOME';
  stageName: string;
  description: string;
  isConfirmed: boolean;
}

export interface PlacementDriveDto {
  driveId: string;
  companyName: string;
  hostCollegeId: string;
  hostCollegeName: string;
  hostCollegeOfficialName: string;
  driveTitle: string;
  roleTitle: string;
  roleDescription: string;
  workLocation: string | null;
  employmentType: string | null;
  compensationDetails: string | null;
  workCultureDetails: string | null;
  eligibilityDetails: string | null;
  driveStatus: string;
  publicationStatus: string;
  stages: PlacementStageDto[];
  lastUpdatedAt: string;
  isSyntheticSample: boolean;
}

export interface PublicPlacementOutcomeDto {
  outcomeId: string;
  driveId: string | null;
  companyName: string;
  collegeId: string;
  collegeName: string;
  roleTitle: string;
  outcomeType: string;
  batchYear: number;
  aggregateCount: number;
  disclosureStatus: 'PRIVATE' | 'ANONYMISED' | 'APPROVED_NAMED';
  studentDisplayName: string | null;
  studentBranch: string | null;
  studentCourse: string | null;
  isSyntheticSample: boolean;
}

export interface ManagedPlacementOutcomeDto extends PublicPlacementOutcomeDto {
  collegeAuthorised?: boolean;
  studentConsentGiven?: boolean;
}

export interface PlacementsListResponse {
  drives: PlacementDriveDto[];
  outcomes: PublicPlacementOutcomeDto[];
  colleges: PlacementCollegeOption[];
  appliedFilters: {
    search: string;
    collegeId: string;
  };
  isSyntheticSample: boolean;
}

export interface PlacementDetailResponse {
  drive: PlacementDriveDto;
  outcomes: PublicPlacementOutcomeDto[];
  isSyntheticSample: boolean;
}

export interface PlacementManageOverviewResponse {
  isMainAdmin: boolean;
  assignedCollegeId: string | null;
  assignedCollegeName: string;
  colleges: PlacementCollegeOption[];
  drives: PlacementDriveDto[];
  outcomes: ManagedPlacementOutcomeDto[];
  isSyntheticSample: boolean;
}

export interface PlacementDrivePayload {
  companyName: string;
  roleTitle: string;
  driveTitle?: string;
  roleDescription: string;
  hostCollegeId?: string;
  workLocation?: string;
  employmentType?: string;
  compensationDetails?: string;
  eligibilityDetails?: string;
  driveStatus?: string;
  publicationStatus?: 'DRAFT' | 'PUBLISHED';
  prePlacementDetails?: string;
  screeningDetails?: string;
  interviewDetails?: string;
  offerDetails?: string;
}

export interface PlacementOutcomePayload {
  driveId?: string;
  companyName: string;
  roleTitle: string;
  collegeId?: string;
  outcomeType: string;
  batchYear: number;
  aggregateCount: number;
  disclosureStatus: 'ANONYMISED' | 'APPROVED_NAMED' | 'PRIVATE';
  studentDisplayName?: string;
  studentBranch?: string;
  studentCourse?: string;
  collegeAuthorised?: boolean;
  studentConsentGiven?: boolean;
}

export async function fetchPlacementsApi(filters: {
  search?: string;
  collegeId?: string;
}): Promise<PlacementsListResponse> {
  const params = new URLSearchParams();
  if (filters.search?.trim()) {
    params.set('search', filters.search.trim());
  }
  if (filters.collegeId && filters.collegeId !== 'ALL') {
    params.set('collegeId', filters.collegeId);
  }
  const query = params.toString();
  const res = await apiRequest<PlacementsListResponse>(query ? `/placements?${query}` : '/placements');
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data;
}

export async function fetchPlacementDriveDetailApi(
  driveId: string,
): Promise<PlacementDetailResponse> {
  const res = await apiRequest<PlacementDetailResponse>(
    `/placements/${encodeURIComponent(driveId)}`,
  );
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data;
}

export async function fetchPlacementManageOverviewApi(): Promise<PlacementManageOverviewResponse> {
  const res = await apiRequest<PlacementManageOverviewResponse>('/placements/manage/overview');
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data;
}

export async function createPlacementDriveApi(
  payload: PlacementDrivePayload,
): Promise<PlacementDriveDto> {
  const res = await apiRequest<{ drive: PlacementDriveDto }>('/placements/manage/drives', {
    method: 'POST',
    body: payload,
  });
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data.drive;
}

export async function updatePlacementDriveApi(
  driveId: string,
  payload: PlacementDrivePayload,
): Promise<PlacementDriveDto> {
  const res = await apiRequest<{ drive: PlacementDriveDto }>(
    `/placements/manage/drives/${encodeURIComponent(driveId)}`,
    {
      method: 'PATCH',
      body: payload,
    },
  );
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data.drive;
}

export async function createPlacementOutcomeApi(
  payload: PlacementOutcomePayload,
): Promise<ManagedPlacementOutcomeDto> {
  const res = await apiRequest<{ outcome: ManagedPlacementOutcomeDto }>(
    '/placements/manage/outcomes',
    {
      method: 'POST',
      body: payload,
    },
  );
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data.outcome;
}

export async function updatePlacementOutcomeApi(
  outcomeId: string,
  payload: Partial<PlacementOutcomePayload>,
): Promise<ManagedPlacementOutcomeDto> {
  const res = await apiRequest<{ outcome: ManagedPlacementOutcomeDto }>(
    `/placements/manage/outcomes/${encodeURIComponent(outcomeId)}`,
    {
      method: 'PATCH',
      body: payload,
    },
  );
  if (!res.success) {
    throw new Error(res.error.message);
  }
  return res.data.outcome;
}
