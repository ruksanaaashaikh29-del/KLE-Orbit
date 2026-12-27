import type { FrontendModuleDescriptor } from '../../shared/types/index.ts';

export const campusEventsAssistantFrontendModule: FrontendModuleDescriptor = {
  id: 'campus-events-assistant',
  name: 'Campus Events Assistant',
  apiPrefix: '/api/v1/campus-events-assistant',
  responsibility: 'Grounded technical and cultural events assistant boundary',
  stageStatus: 'FOUNDATION_ONLY',
};
