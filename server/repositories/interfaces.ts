/**
 * Typed repository interfaces reflecting the logical entities in 03_Database_Design_Document.md.
 *
 * No production database is connected in Stage 1. Feature modules will depend on these
 * interfaces so mock repositories can be swapped for persistent storage in the final DB stage.
 */

import type {
  AccountStatus,
  AnnouncementPriority,
  CategoryScope,
  ContentStatus,
  EventStatus,
  OutcomeDisclosureStatus,
  PlacementStageType,
  RoleAssignment,
  UserRole,
} from '../shared/types.ts';

export interface CollegeRecord {
  collegeId: string;
  officialName: string;
  shortName: string;
  branchCode: string;
  city: string;
  state: string;
  isActive: boolean;
  /** Explicitly identifies illustrative placeholder data during pre-DB stages. */
  isSyntheticSample: boolean;
}

export interface AnnouncementRecord {
  announcementId: string;
  title: string;
  body: string;
  priority: AnnouncementPriority;
  targetCollegeId: string | null;
  category: CategoryScope;
  status: ContentStatus;
  publishedAt: string | null;
  isSyntheticSample: boolean;
}

/**
 * Event record strictly aligned with Release 1 PRD §8.
 * Intentionally excludes registration deadline and external registration link fields.
 */
export interface EventMutableFields {
  category: CategoryScope.TECHNICAL | CategoryScope.CULTURAL;
  eventType: string;
  title: string;
  description: string;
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
  lifecycleStatus: EventStatus;
}

export interface EventEditProposalRecord {
  proposalId: string;
  eventId: string;
  proposedByUserId: string;
  proposedByName: string;
  proposedChanges: Partial<EventMutableFields>;
  changeSummary: string;
  isMajorChange: boolean;
  status:
    | ContentStatus.SUBMITTED
    | ContentStatus.APPROVED
    | ContentStatus.REJECTED
    | ContentStatus.NEEDS_CORRECTION;
  submittedAt: string;
  reviewedByUserId: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
}

export interface EventRecord {
  eventId: string;
  category: CategoryScope.TECHNICAL | CategoryScope.CULTURAL;
  hostCollegeId: string;
  title: string;
  description: string;
  eventType: string;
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
  lifecycleStatus: EventStatus;
  publicationStatus: ContentStatus;
  priority: AnnouncementPriority;
  sourceType: 'MANUAL' | 'AI_ASSISTED';
  lastUpdatedAt: string;
  isSyntheticSample: boolean;
  submittedByUserId?: string | null;
  submittedByName?: string | null;
  submittedAt?: string | null;
  reviewedByUserId?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  reviewNote?: string | null;
  approvedAt?: string | null;
  pendingEditProposal?: EventEditProposalRecord | null;
}

export type NotificationCategory =
  | 'EVENT_APPROVED'
  | 'EVENT_DECISION'
  | 'REGISTRATION_DECISION'
  | 'PLACEMENT_UPDATE'
  | 'GENERAL';

export interface UserNotificationRecord {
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
  dedupeKey?: string | null;
  deliveryStatus?: 'DELIVERED' | 'SKIPPED_DUPLICATE';
}

export type RegistrationType = 'INDIVIDUAL' | 'TEAM';

export type RegistrationStatus = 'PENDING' | 'SELECTED' | 'NOT_SELECTED' | 'CANCELLED';

/**
 * Team member details submitted together by one team leader.
 * Individual per-member selection status is intentionally excluded by design (unified team outcome).
 */
export interface TeamMemberRecord {
  fullName: string;
  registerNumber: string | null;
  phoneNumber: string | null;
  semester: number | null;
}

export interface EventRegistrationRecord {
  registrationId: string;
  eventId: string;
  eventName: string;
  organisingCollegeId: string;
  organisingCollegeName: string;
  homeCollegeId: string;
  homeCollegeName: string;
  studentUserId: string;
  studentEmail: string;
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
  members: TeamMemberRecord[];
  teamSelectionUnified: boolean;
  status: RegistrationStatus;
  registeredAt: string;
  cancelledAt: string | null;
  statusUpdatedAt: string | null;
  statusUpdatedByUserId: string | null;
  statusUpdatedByName: string | null;
  statusNote: string | null;
  isSyntheticSample: boolean;
}

export interface FinalListEntryRecord {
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
  members: TeamMemberRecord[];
  registeredAt: string;
  status: 'SELECTED';
}

export interface FinalListSubmissionRecord {
  submissionId: string;
  eventId: string;
  eventName: string;
  organisingCollegeId: string;
  organisingCollegeName: string;
  homeCollegeId: string;
  homeCollegeName: string;
  submittedByUserId: string;
  submittedByName: string;
  submittedAt: string;
  selectedEntries: FinalListEntryRecord[];
  isSyntheticSample: boolean;
}

export interface PlacementStageRecord {
  stageId: string;
  driveId: string;
  stageOrder: number;
  stageType: PlacementStageType;
  stageName: string;
  description: string;
  isConfirmed: boolean;
}

export interface PlacementDriveRecord {
  driveId: string;
  companyName: string;
  hostCollegeId: string;
  driveTitle: string;
  roleTitle: string;
  roleDescription: string;
  workLocation: string | null;
  employmentType: string | null;
  compensationDetails: string | null;
  workCultureDetails: string | null;
  eligibilityDetails: string | null;
  driveStatus: EventStatus;
  publicationStatus: ContentStatus;
  stages: PlacementStageRecord[];
  lastUpdatedAt: string;
  isSyntheticSample: boolean;
}

/**
 * Placement outcome record enforcing Stage 0 / Stage 10 privacy decisions:
 * - Aggregate / anonymised results by default.
 * - Named display (name, branch, course, company ONLY) requires BOTH
 *   collegeAuthorised === true AND studentConsentGiven === true.
 * - Intentionally excludes marks, marksheets, contacts, home addresses, and private documents.
 */
export interface PlacementOutcomeRecord {
  outcomeId: string;
  driveId: string | null;
  companyName: string;
  collegeId: string;
  roleTitle: string;
  outcomeType: string;
  batchYear: number;
  aggregateCount: number;
  disclosureStatus: OutcomeDisclosureStatus;
  studentDisplayName?: string | null;
  studentBranch?: string | null;
  studentCourse?: string | null;
  collegeAuthorised?: boolean;
  studentConsentGiven?: boolean;
  isSyntheticSample: boolean;
}

export interface SubmissionRecord {
  submissionId: string;
  contentType: CategoryScope.TECHNICAL | CategoryScope.CULTURAL | CategoryScope.PLACEMENT;
  recordId: string;
  submittedByUserId: string;
  status: ContentStatus;
  reviewNote: string | null;
  submittedAt: string;
  reviewedAt: string | null;
}

export interface AuditLogRecord {
  auditId: string;
  actorUserId: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}

export interface CollegeRepository {
  listActive(): Promise<CollegeRecord[]>;
  listAll(): Promise<CollegeRecord[]>;
  findById(collegeId: string): Promise<CollegeRecord | null>;
  create(record: CollegeRecord): Promise<CollegeRecord>;
  update(
    collegeId: string,
    updater: (current: CollegeRecord) => CollegeRecord,
  ): Promise<CollegeRecord | null>;
}

export interface AnnouncementRepository {
  listPublished(): Promise<AnnouncementRecord[]>;
}

export interface EventRepository {
  listPublishedByCategory(
    category: CategoryScope.TECHNICAL | CategoryScope.CULTURAL,
  ): Promise<EventRecord[]>;
  listAllPublished(): Promise<EventRecord[]>;
  findPublishedById(eventId: string): Promise<EventRecord | null>;
  findById(eventId: string): Promise<EventRecord | null>;
  listByCollege(collegeId: string): Promise<EventRecord[]>;
  listBySubmitter(userId: string): Promise<EventRecord[]>;
  createEvent(record: EventRecord): Promise<EventRecord>;
  updateEvent(
    eventId: string,
    updater: (current: EventRecord) => EventRecord,
  ): Promise<EventRecord | null>;
}

export interface NotificationRepository {
  append(
    entry: Omit<UserNotificationRecord, 'notificationId' | 'createdAt' | 'isRead'>,
  ): Promise<UserNotificationRecord>;
  listForUser(userId: string): Promise<UserNotificationRecord[]>;
  markRead(userId: string, notificationId: string): Promise<UserNotificationRecord | null>;
  markAllRead(userId: string): Promise<number>;
}

export interface RegistrationRepository {
  create(record: EventRegistrationRecord): Promise<EventRegistrationRecord>;
  findById(registrationId: string): Promise<EventRegistrationRecord | null>;
  listByStudent(studentUserId: string): Promise<EventRegistrationRecord[]>;
  listByHomeCollege(homeCollegeId: string): Promise<EventRegistrationRecord[]>;
  findActiveForStudentAndEvent(
    studentUserId: string,
    eventId: string,
  ): Promise<EventRegistrationRecord | null>;
  listByEvent(eventId: string): Promise<EventRegistrationRecord[]>;
  update(
    registrationId: string,
    updater: (current: EventRegistrationRecord) => EventRegistrationRecord,
  ): Promise<EventRegistrationRecord | null>;
}

export interface FinalListSubmissionRepository {
  create(record: FinalListSubmissionRecord): Promise<FinalListSubmissionRecord>;
  findByEventAndHomeCollege(
    eventId: string,
    homeCollegeId: string,
  ): Promise<FinalListSubmissionRecord | null>;
  listByHomeCollege(homeCollegeId: string): Promise<FinalListSubmissionRecord[]>;
  listByEvent(eventId: string): Promise<FinalListSubmissionRecord[]>;
  listByOrganisingCollege(organisingCollegeId: string): Promise<FinalListSubmissionRecord[]>;
}

export interface PlacementRepository {
  listPublishedDrives(): Promise<PlacementDriveRecord[]>;
  listAllDrives(): Promise<PlacementDriveRecord[]>;
  findDriveById(driveId: string): Promise<PlacementDriveRecord | null>;
  createDrive(record: PlacementDriveRecord): Promise<PlacementDriveRecord>;
  updateDrive(
    driveId: string,
    updater: (current: PlacementDriveRecord) => PlacementDriveRecord,
  ): Promise<PlacementDriveRecord | null>;
  listPublicOutcomes(): Promise<PlacementOutcomeRecord[]>;
  listAllOutcomes(): Promise<PlacementOutcomeRecord[]>;
  findOutcomeById(outcomeId: string): Promise<PlacementOutcomeRecord | null>;
  createOutcome(record: PlacementOutcomeRecord): Promise<PlacementOutcomeRecord>;
  updateOutcome(
    outcomeId: string,
    updater: (current: PlacementOutcomeRecord) => PlacementOutcomeRecord,
  ): Promise<PlacementOutcomeRecord | null>;
}

export interface UserAccountRecord {
  userId: string;
  email: string;
  passwordHash: string;
  fullName: string;
  collegeId: string | null;
  accountStatus: AccountStatus;
  roles: RoleAssignment[];
  course: string | null;
  registrationNumber: string | null;
  staffId: string | null;
  phone: string | null;
  department: string | null;
  designation: string | null;
  /** Hash of Principal one-time activation credential issued by Main Admin. */
  activationCredentialHash?: string | null;
  mustSetPassword?: boolean;
  isSyntheticSample: boolean;
  createdAt: string;
}

export interface ProfessorInvitationRecord {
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

export interface SimulatedErrorLogRecord {
  errorId: string;
  type: 'FAILED_LOGIN' | 'APP_ERROR' | 'FAILED_OPERATION';
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  route: string;
  message: string;
  actorEmail: string | null;
  occurredAt: string;
  isSimulated: boolean;
}

export interface PlatformSettingsRecord {
  collegeName: string;
  allowStudentSignup: boolean;
  requirePrincipalApprovalForEvents: boolean;
  requirePrincipalApprovalAfterInviteCode: boolean;
  invitationExpiryDays: number;
  maintenanceNotice: string;
  updatedAt: string;
  updatedByName: string;
}

export interface ProfessorAccessRequestRecord {
  requestId: string;
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  collegeId: string;
  department: string;
  designation: string;
  justification: string;
  staffId?: string | null;
  invitationCode?: string | null;
  status: AccountStatus;
  reviewedByUserId: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  createdAt: string;
  isSyntheticSample: boolean;
}

export interface IdentityRepository {
  findAccountByEmail(email: string): Promise<UserAccountRecord | null>;
  findAccountByRegistrationNumber(registrationNumber: string): Promise<UserAccountRecord | null>;
  findAccountById(userId: string): Promise<UserAccountRecord | null>;
  listAccounts(): Promise<UserAccountRecord[]>;
  updateAccountAccess(
    userId: string,
    updater: (current: UserAccountRecord) => UserAccountRecord,
  ): Promise<UserAccountRecord | null>;
  updateAccountPassword(userId: string, newPassword: string): Promise<UserAccountRecord | null>;
  deleteAccountById(userId: string): Promise<UserAccountRecord | null>;
  hasMainAdminAccount(): Promise<boolean>;
  claimFirstMainAdmin(input: {
    fullName: string;
    email: string;
    password: string;
  }): Promise<
    | { created: true; account: UserAccountRecord }
    | { created: false; reason: 'ALREADY_CLAIMED' | 'CONFLICT_EMAIL' | 'PERSIST_FAILED' }
  >;
  createStudentAccount(input: {
    fullName: string;
    collegeId: string;
    registrationNumber: string;
    course: string;
    email: string;
    phone?: string;
    password: string;
  }): Promise<UserAccountRecord>;
  createProfessorFromInvitation(input: {
    fullName: string;
    collegeId: string;
    email: string;
    staffId?: string;
    invitationCode: string;
    password: string;
    initialStatus: AccountStatus;
  }): Promise<{ account: UserAccountRecord; request: ProfessorAccessRequestRecord | null }>;
  createProfessorRequest(input: {
    fullName: string;
    collegeId: string;
    department: string;
    designation: string;
    email: string;
    phone: string;
    password: string;
    justification: string;
  }): Promise<ProfessorAccessRequestRecord>;
  findProfessorRequestById(requestId: string): Promise<ProfessorAccessRequestRecord | null>;
  listProfessorRequests(collegeIdFilter?: string | null): Promise<ProfessorAccessRequestRecord[]>;
  reviewProfessorRequest(input: {
    requestId: string;
    decision: 'APPROVE' | 'REJECT';
    reviewerUserId: string;
    reviewerName: string;
    reviewNote?: string;
  }): Promise<ProfessorAccessRequestRecord | null>;
  issuePrincipalActivation(input: {
    userId?: string;
    email: string;
    fullName: string;
    activationCode: string;
  }): Promise<UserAccountRecord>;
  // Invitation management
  createInvitation(input: {
    invitedName: string;
    invitedEmail: string;
    staffId?: string;
    createdByUserId: string;
    createdByName: string;
    expiryDays: number;
  }): Promise<ProfessorInvitationRecord>;
  listInvitations(): Promise<ProfessorInvitationRecord[]>;
  findInvitationByCode(code: string): Promise<ProfessorInvitationRecord | null>;
  redeemInvitation(input: {
    code: string;
    userId: string;
    email: string;
  }): Promise<ProfessorInvitationRecord | null>;
  revokeInvitation(invitationId: string): Promise<ProfessorInvitationRecord | null>;
}

export interface ErrorLogRepository {
  append(entry: Omit<SimulatedErrorLogRecord, 'errorId' | 'occurredAt' | 'isSimulated'>): Promise<SimulatedErrorLogRecord>;
  list(limit?: number): Promise<SimulatedErrorLogRecord[]>;
}

export interface PlatformSettingsRepository {
  get(): Promise<PlatformSettingsRecord>;
  update(patch: Partial<Omit<PlatformSettingsRecord, 'updatedAt'>>, updatedByName: string): Promise<PlatformSettingsRecord>;
}

export interface AuditLogRepository {
  append(entry: Omit<AuditLogRecord, 'auditId' | 'createdAt'>): Promise<AuditLogRecord>;
  listRecent(limit: number): Promise<AuditLogRecord[]>;
}

export interface RepositoryRegistry {
  mode: 'mock';
  colleges: CollegeRepository;
  announcements: AnnouncementRepository;
  events: EventRepository;
  notifications: NotificationRepository;
  registrations: RegistrationRepository;
  finalSubmissions: FinalListSubmissionRepository;
  placements: PlacementRepository;
  identity: IdentityRepository;
  auditLogs: AuditLogRepository;
  errorLogs: ErrorLogRepository;
  settings: PlatformSettingsRepository;
}
