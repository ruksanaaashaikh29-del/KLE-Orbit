import type { FrontendModuleDescriptor } from '../../shared/types/index.ts';

export const studentRosterFrontendModule: FrontendModuleDescriptor = {
  id: 'student-roster',
  name: 'Student Roster',
  apiPrefix: '/api/v1/student-roster',
  responsibility: 'Restricted administrator roster management boundary',
  stageStatus: 'FOUNDATION_ONLY',
};
