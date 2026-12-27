/**
 * In-memory mock repository implementations (SIMULATED — NO DATABASE CONNECTED).
 */

import crypto from 'node:crypto';
import { CategoryScope, ContentStatus, OutcomeDisclosureStatus } from '../../shared/types.ts';
import type {
  AuditLogRecord,
  CollegeRecord,
  EventRegistrationRecord,
  EventRecord,
  FinalListSubmissionRecord,
  PlacementDriveRecord,
  PlacementOutcomeRecord,
  PlatformSettingsRecord,
  RepositoryRegistry,
  SimulatedErrorLogRecord,
  UserNotificationRecord,
} from '../interfaces.ts';
import { createMockIdentityRepository } from './identity-store.ts';
import {
  MOCK_ANNOUNCEMENTS,
  MOCK_COLLEGES,
  MOCK_EVENTS,
  MOCK_PLACEMENT_DRIVES,
  MOCK_PLACEMENT_OUTCOMES,
} from './mock-data.ts';

export interface MockRepositoryRegistryOptions {
  adminBootstrapStatePath?: string;
}

export function createMockRepositoryRegistry(
  options: MockRepositoryRegistryOptions = {},
): RepositoryRegistry {
  const auditTrail: AuditLogRecord[] = [];
  const notificationsStore: UserNotificationRecord[] = [];
  const registrationsStore: EventRegistrationRecord[] = [];
  const finalSubmissionsStore: FinalListSubmissionRecord[] = [];
  const placementDrivesStore: PlacementDriveRecord[] = MOCK_PLACEMENT_DRIVES.map((drive) => ({
    ...drive,
    stages: drive.stages.map((stage) => ({ ...stage })),
  }));
  const placementOutcomesStore: PlacementOutcomeRecord[] = MOCK_PLACEMENT_OUTCOMES.map(
    (outcome) => ({ ...outcome }),
  );
  const eventsStore: EventRecord[] = MOCK_EVENTS.map((item) => ({
    ...item,
    pendingEditProposal: item.pendingEditProposal ? { ...item.pendingEditProposal } : null,
  }));
  const collegesStore: CollegeRecord[] = MOCK_COLLEGES.map((college) => ({ ...college }));
  const identity = createMockIdentityRepository({
    adminBootstrapStatePath: options.adminBootstrapStatePath,
  });

  // Seed realistic simulated prototype audit & error monitoring records
  auditTrail.push(
    {
      auditId: 'audit-seed-1',
      actorUserId: 'mock-principal-a',
      actorRole: 'TEACHER' as AuditLogRecord['actorRole'],
      action: 'CREATE_PROFESSOR_INVITATION',
      entityType: 'PROFESSOR_INVITATION',
      entityId: 'inv-sample-unused',
      summary: 'Issued single-use invitation KLE-INV-ALPHA1 for rajesh.patil@kle-sample.edu.',
      createdAt: '2026-12-23T09:00:00.000Z',
    },
    {
      auditId: 'audit-seed-2',
      actorUserId: 'simulated-system',
      actorRole: 'SUPER_ADMIN' as AuditLogRecord['actorRole'],
      action: 'ISSUE_PRINCIPAL_ACTIVATION',
      entityType: 'USER_ACCOUNT',
      entityId: 'mock-principal-activate',
      summary: 'Simulated demo: sample pending Principal activation credential queued for principal.new@kle-sample.edu.',
      createdAt: '2026-12-20T10:00:00.000Z',
    },
    {
      auditId: 'audit-seed-3',
      actorUserId: 'mock-principal-a',
      actorRole: 'TEACHER' as AuditLogRecord['actorRole'],
      action: 'DEACTIVATE_STUDENT',
      entityType: 'USER_ACCOUNT',
      entityId: 'mock-student-4',
      summary: 'Deactivated student priya.desai@kle-sample.edu (account record preserved).',
      createdAt: '2026-12-21T14:15:00.000Z',
    },
  );

  const errorLogsStore: SimulatedErrorLogRecord[] = [
    {
      errorId: 'err-sim-1',
      type: 'FAILED_LOGIN',
      severity: 'LOW',
      route: '/api/v1/identity/login',
      message: 'Simulated demo: invalid password attempt recorded for monitoring preview.',
      actorEmail: 'student.demo@kle-sample.edu',
      occurredAt: '2026-12-24T08:12:00.000Z',
      isSimulated: true,
    },
    {
      errorId: 'err-sim-2',
      type: 'FAILED_OPERATION',
      severity: 'MEDIUM',
      route: '/api/v1/identity/professors/redeem-invitation',
      message: 'Simulated demo: rejected expired invitation code KLE-INV-EXP003.',
      actorEmail: 'deepa.naik@kle-sample.edu',
      occurredAt: '2026-12-23T16:40:00.000Z',
      isSimulated: true,
    },
    {
      errorId: 'err-sim-3',
      type: 'APP_ERROR',
      severity: 'LOW',
      route: '/api/v1/events/upload',
      message: 'Simulated demo: placeholder poster upload validation timeout (prototype only).',
      actorEmail: null,
      occurredAt: '2026-12-22T11:25:00.000Z',
      isSimulated: true,
    },
  ];

  let platformSettings: PlatformSettingsRecord = {
    collegeName: 'KLE College',
    allowStudentSignup: true,
    requirePrincipalApprovalForEvents: true,
    requirePrincipalApprovalAfterInviteCode: true,
    invitationExpiryDays: 14,
    maintenanceNotice: '',
    updatedAt: '2026-12-23T00:00:00.000Z',
    updatedByName: 'System Defaults (Sample)',
  };

  return {
    mode: 'mock',
    identity,
    colleges: {
      async listActive() {
        return collegesStore.filter((college) => college.isActive).map((college) => ({ ...college }));
      },
      async listAll() {
        return collegesStore.map((college) => ({ ...college }));
      },
      async findById(collegeId) {
        const found = collegesStore.find((college) => college.collegeId === collegeId);
        return found ? { ...found } : null;
      },
      async create(record) {
        const cloned: CollegeRecord = { ...record };
        collegesStore.push(cloned);
        return { ...cloned };
      },
      async update(collegeId, updater) {
        const idx = collegesStore.findIndex((college) => college.collegeId === collegeId);
        if (idx === -1) {
          return null;
        }
        const updated = updater({ ...collegesStore[idx]! });
        const cloned: CollegeRecord = { ...updated };
        collegesStore[idx] = cloned;
        return { ...cloned };
      },
    },
    announcements: {
      async listPublished() {
        return MOCK_ANNOUNCEMENTS.filter((item) => item.status === ContentStatus.PUBLISHED);
      },
    },
    events: {
      async listPublishedByCategory(category: CategoryScope.TECHNICAL | CategoryScope.CULTURAL) {
        return eventsStore.filter(
          (item) =>
            item.category === category && item.publicationStatus === ContentStatus.PUBLISHED,
        );
      },
      async listAllPublished() {
        return eventsStore.filter((item) => item.publicationStatus === ContentStatus.PUBLISHED);
      },
      async findPublishedById(eventId) {
        return (
          eventsStore.find(
            (item) =>
              item.eventId === eventId && item.publicationStatus === ContentStatus.PUBLISHED,
          ) ?? null
        );
      },
      async findById(eventId) {
        return eventsStore.find((item) => item.eventId === eventId) ?? null;
      },
      async listByCollege(collegeId) {
        return eventsStore
          .filter((item) => item.hostCollegeId === collegeId)
          .sort((a, b) => b.lastUpdatedAt.localeCompare(a.lastUpdatedAt));
      },
      async listBySubmitter(userId) {
        return eventsStore
          .filter((item) => item.submittedByUserId === userId)
          .sort((a, b) => b.lastUpdatedAt.localeCompare(a.lastUpdatedAt));
      },
      async createEvent(record) {
        const cloned: EventRecord = {
          ...record,
          pendingEditProposal: record.pendingEditProposal ? { ...record.pendingEditProposal } : null,
        };
        eventsStore.push(cloned);
        return cloned;
      },
      async updateEvent(eventId, updater) {
        const idx = eventsStore.findIndex((item) => item.eventId === eventId);
        if (idx === -1) {
          return null;
        }
        const current = eventsStore[idx]!;
        const updated = updater(current);
        eventsStore[idx] = updated;
        return updated;
      },
    },
    notifications: {
      async append(entry) {
        if (entry.dedupeKey) {
          const existing = notificationsStore.find(
            (item) =>
              item.recipientUserId === entry.recipientUserId &&
              item.dedupeKey === entry.dedupeKey,
          );
          if (existing) {
            return { ...existing };
          }
        }
        const record: UserNotificationRecord = {
          ...entry,
          notificationId: `notif-${crypto.randomUUID()}`,
          createdAt: new Date().toISOString(),
          isRead: false,
          readAt: null,
          category: entry.category ?? 'GENERAL',
          organisingCollegeName: entry.organisingCollegeName ?? null,
          driveId: entry.driveId ?? null,
          dedupeKey: entry.dedupeKey ?? null,
          deliveryStatus: 'DELIVERED',
        };
        notificationsStore.push(record);
        return { ...record };
      },
      async listForUser(userId) {
        return notificationsStore
          .filter((item) => item.recipientUserId === userId)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map((item) => ({ ...item }));
      },
      async markRead(userId, notificationId) {
        const idx = notificationsStore.findIndex(
          (item) => item.notificationId === notificationId && item.recipientUserId === userId,
        );
        if (idx === -1) {
          return null;
        }
        const current = notificationsStore[idx]!;
        if (current.isRead) {
          return { ...current };
        }
        const updated: UserNotificationRecord = {
          ...current,
          isRead: true,
          readAt: new Date().toISOString(),
        };
        notificationsStore[idx] = updated;
        return { ...updated };
      },
      async markAllRead(userId) {
        const now = new Date().toISOString();
        let count = 0;
        for (let i = 0; i < notificationsStore.length; i += 1) {
          const item = notificationsStore[i]!;
          if (item.recipientUserId === userId && !item.isRead) {
            notificationsStore[i] = { ...item, isRead: true, readAt: now };
            count += 1;
          }
        }
        return count;
      },
    },
    registrations: {
      async create(record) {
        const cloned: EventRegistrationRecord = {
          ...record,
          members: record.members.map((member) => ({ ...member })),
        };
        registrationsStore.push(cloned);
        return {
          ...cloned,
          members: cloned.members.map((member) => ({ ...member })),
        };
      },
      async findById(registrationId) {
        const found = registrationsStore.find((item) => item.registrationId === registrationId);
        if (!found) {
          return null;
        }
        return {
          ...found,
          members: found.members.map((member) => ({ ...member })),
        };
      },
      async listByStudent(studentUserId) {
        return registrationsStore
          .filter((item) => item.studentUserId === studentUserId)
          .sort((a, b) => b.registeredAt.localeCompare(a.registeredAt))
          .map((item) => ({
            ...item,
            members: item.members.map((member) => ({ ...member })),
          }));
      },
      async listByHomeCollege(homeCollegeId) {
        return registrationsStore
          .filter((item) => item.homeCollegeId === homeCollegeId)
          .sort((a, b) => b.registeredAt.localeCompare(a.registeredAt))
          .map((item) => ({
            ...item,
            members: item.members.map((member) => ({ ...member })),
          }));
      },
      async findActiveForStudentAndEvent(studentUserId, eventId) {
        const found = registrationsStore.find(
          (item) =>
            item.studentUserId === studentUserId &&
            item.eventId === eventId &&
            item.status !== 'CANCELLED',
        );
        if (!found) {
          return null;
        }
        return {
          ...found,
          members: found.members.map((member) => ({ ...member })),
        };
      },
      async listByEvent(eventId) {
        return registrationsStore
          .filter((item) => item.eventId === eventId)
          .sort((a, b) => b.registeredAt.localeCompare(a.registeredAt))
          .map((item) => ({
            ...item,
            members: item.members.map((member) => ({ ...member })),
          }));
      },
      async update(registrationId, updater) {
        const idx = registrationsStore.findIndex((item) => item.registrationId === registrationId);
        if (idx === -1) {
          return null;
        }
        const current = registrationsStore[idx]!;
        const next = updater({
          ...current,
          members: current.members.map((member) => ({ ...member })),
        });
        const cloned: EventRegistrationRecord = {
          ...next,
          members: next.members.map((member) => ({ ...member })),
        };
        registrationsStore[idx] = cloned;
        return {
          ...cloned,
          members: cloned.members.map((member) => ({ ...member })),
        };
      },
    },
    finalSubmissions: {
      async create(record) {
        const cloned: FinalListSubmissionRecord = {
          ...record,
          selectedEntries: record.selectedEntries.map((entry) => ({
            ...entry,
            members: entry.members.map((member) => ({ ...member })),
          })),
        };
        finalSubmissionsStore.push(cloned);
        return {
          ...cloned,
          selectedEntries: cloned.selectedEntries.map((entry) => ({
            ...entry,
            members: entry.members.map((member) => ({ ...member })),
          })),
        };
      },
      async findByEventAndHomeCollege(eventId, homeCollegeId) {
        const found = finalSubmissionsStore.find(
          (item) => item.eventId === eventId && item.homeCollegeId === homeCollegeId,
        );
        if (!found) {
          return null;
        }
        return {
          ...found,
          selectedEntries: found.selectedEntries.map((entry) => ({
            ...entry,
            members: entry.members.map((member) => ({ ...member })),
          })),
        };
      },
      async listByHomeCollege(homeCollegeId) {
        return finalSubmissionsStore
          .filter((item) => item.homeCollegeId === homeCollegeId)
          .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
          .map((item) => ({
            ...item,
            selectedEntries: item.selectedEntries.map((entry) => ({
              ...entry,
              members: entry.members.map((member) => ({ ...member })),
            })),
          }));
      },
      async listByEvent(eventId) {
        return finalSubmissionsStore
          .filter((item) => item.eventId === eventId)
          .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
          .map((item) => ({
            ...item,
            selectedEntries: item.selectedEntries.map((entry) => ({
              ...entry,
              members: entry.members.map((member) => ({ ...member })),
            })),
          }));
      },
      async listByOrganisingCollege(organisingCollegeId) {
        return finalSubmissionsStore
          .filter((item) => item.organisingCollegeId === organisingCollegeId)
          .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
          .map((item) => ({
            ...item,
            selectedEntries: item.selectedEntries.map((entry) => ({
              ...entry,
              members: entry.members.map((member) => ({ ...member })),
            })),
          }));
      },
    },
    placements: {
      async listPublishedDrives() {
        return placementDrivesStore
          .filter((item) => item.publicationStatus === ContentStatus.PUBLISHED)
          .sort((a, b) => b.lastUpdatedAt.localeCompare(a.lastUpdatedAt))
          .map((drive) => ({
            ...drive,
            stages: drive.stages.map((stage) => ({ ...stage })),
          }));
      },
      async listAllDrives() {
        return placementDrivesStore
          .slice()
          .sort((a, b) => b.lastUpdatedAt.localeCompare(a.lastUpdatedAt))
          .map((drive) => ({
            ...drive,
            stages: drive.stages.map((stage) => ({ ...stage })),
          }));
      },
      async findDriveById(driveId) {
        const found = placementDrivesStore.find((item) => item.driveId === driveId);
        if (!found) {
          return null;
        }
        return {
          ...found,
          stages: found.stages.map((stage) => ({ ...stage })),
        };
      },
      async createDrive(record) {
        const cloned: PlacementDriveRecord = {
          ...record,
          stages: record.stages.map((stage) => ({ ...stage })),
        };
        placementDrivesStore.push(cloned);
        return {
          ...cloned,
          stages: cloned.stages.map((stage) => ({ ...stage })),
        };
      },
      async updateDrive(driveId, updater) {
        const idx = placementDrivesStore.findIndex((item) => item.driveId === driveId);
        if (idx === -1) {
          return null;
        }
        const current = placementDrivesStore[idx]!;
        const updated = updater({
          ...current,
          stages: current.stages.map((stage) => ({ ...stage })),
        });
        const cloned: PlacementDriveRecord = {
          ...updated,
          stages: updated.stages.map((stage) => ({ ...stage })),
        };
        placementDrivesStore[idx] = cloned;
        return {
          ...cloned,
          stages: cloned.stages.map((stage) => ({ ...stage })),
        };
      },
      async listPublicOutcomes() {
        // Privacy safeguard: default read path returns only anonymised / aggregate records.
        return placementOutcomesStore
          .filter((item) => item.disclosureStatus === OutcomeDisclosureStatus.ANONYMISED)
          .map((item) => ({ ...item }));
      },
      async listAllOutcomes() {
        return placementOutcomesStore.map((item) => ({ ...item }));
      },
      async findOutcomeById(outcomeId) {
        const found = placementOutcomesStore.find((item) => item.outcomeId === outcomeId);
        return found ? { ...found } : null;
      },
      async createOutcome(record) {
        const cloned: PlacementOutcomeRecord = { ...record };
        placementOutcomesStore.push(cloned);
        return { ...cloned };
      },
      async updateOutcome(outcomeId, updater) {
        const idx = placementOutcomesStore.findIndex((item) => item.outcomeId === outcomeId);
        if (idx === -1) {
          return null;
        }
        const updated = updater({ ...placementOutcomesStore[idx]! });
        const cloned: PlacementOutcomeRecord = { ...updated };
        placementOutcomesStore[idx] = cloned;
        return { ...cloned };
      },
    },
    auditLogs: {
      async append(entry) {
        const record: AuditLogRecord = {
          ...entry,
          auditId: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
        };
        auditTrail.push(record);
        return record;
      },
      async listRecent(limit) {
        const safeLimit = Math.max(1, Math.min(limit, 100));
        return auditTrail.slice(-safeLimit).reverse();
      },
    },
    errorLogs: {
      async append(entry) {
        const record: SimulatedErrorLogRecord = {
          ...entry,
          errorId: `err-${crypto.randomUUID()}`,
          occurredAt: new Date().toISOString(),
          isSimulated: true,
        };
        errorLogsStore.push(record);
        return { ...record };
      },
      async list(limit = 100) {
        const safeLimit = Math.max(1, Math.min(limit, 200));
        return errorLogsStore.slice(-safeLimit).reverse().map((item) => ({ ...item }));
      },
    },
    settings: {
      async get() {
        return { ...platformSettings };
      },
      async update(patch, updatedByName) {
        platformSettings = {
          ...platformSettings,
          ...patch,
          updatedAt: new Date().toISOString(),
          updatedByName,
        };
        return { ...platformSettings };
      },
    },
  };
}
