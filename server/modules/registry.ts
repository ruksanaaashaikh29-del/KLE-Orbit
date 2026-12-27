/**
 * Central registry of all 16 feature modules documented in 04_File_Structure_Document.md.
 */

import type { BackendModuleDefinition } from './factory.ts';
import { aiExtractionModule } from './ai-extraction/index.ts';
import { announcementsModule } from './announcements/index.ts';
import { auditModule } from './audit/index.ts';
import { campusEventsAssistantModule } from './campus-events-assistant/index.ts';
import { collegesModule } from './colleges/index.ts';
import { culturalEventsModule } from './cultural-events/index.ts';
import { emailModule } from './email/index.ts';
import { fileManagementModule } from './file-management/index.ts';
import { identityModule } from './identity/index.ts';
import { notificationsModule } from './notifications/index.ts';
import { placementAssistantModule } from './placement-assistant/index.ts';
import { placementsModule } from './placements/index.ts';
import { searchModule } from './search/index.ts';
import { studentRosterModule } from './student-roster/index.ts';
import { submissionsReviewModule } from './submissions-review/index.ts';
import { technicalEventsModule } from './technical-events/index.ts';

export const REGISTERED_MODULES: readonly BackendModuleDefinition[] = [
  identityModule,
  collegesModule,
  studentRosterModule,
  technicalEventsModule,
  culturalEventsModule,
  placementsModule,
  announcementsModule,
  submissionsReviewModule,
  fileManagementModule,
  aiExtractionModule,
  campusEventsAssistantModule,
  placementAssistantModule,
  searchModule,
  notificationsModule,
  emailModule,
  auditModule,
];
