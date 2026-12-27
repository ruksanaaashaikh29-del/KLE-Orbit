import type { FrontendModuleDescriptor } from '../shared/types/index.ts';
import { aiExtractionFrontendModule } from './ai-extraction/index.ts';
import { announcementsFrontendModule } from './announcements/index.ts';
import { auditFrontendModule } from './audit/index.ts';
import { campusEventsAssistantFrontendModule } from './campus-events-assistant/index.ts';
import { collegesFrontendModule } from './colleges/index.ts';
import { culturalEventsFrontendModule } from './cultural-events/index.ts';
import { emailFrontendModule } from './email/index.ts';
import { fileManagementFrontendModule } from './file-management/index.ts';
import { identityFrontendModule } from './identity/index.ts';
import { notificationsFrontendModule } from './notifications/index.ts';
import { placementAssistantFrontendModule } from './placement-assistant/index.ts';
import { placementsFrontendModule } from './placements/index.ts';
import { searchFrontendModule } from './search/index.ts';
import { studentRosterFrontendModule } from './student-roster/index.ts';
import { submissionsReviewFrontendModule } from './submissions-review/index.ts';
import { technicalEventsFrontendModule } from './technical-events/index.ts';

export const FRONTEND_MODULES: readonly FrontendModuleDescriptor[] = [
  identityFrontendModule,
  collegesFrontendModule,
  studentRosterFrontendModule,
  technicalEventsFrontendModule,
  culturalEventsFrontendModule,
  placementsFrontendModule,
  announcementsFrontendModule,
  submissionsReviewFrontendModule,
  fileManagementFrontendModule,
  aiExtractionFrontendModule,
  campusEventsAssistantFrontendModule,
  placementAssistantFrontendModule,
  searchFrontendModule,
  notificationsFrontendModule,
  emailFrontendModule,
  auditFrontendModule,
];
