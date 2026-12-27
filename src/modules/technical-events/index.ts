import type { FrontendModuleDescriptor } from '../../shared/types/index.ts';

export const technicalEventsFrontendModule: FrontendModuleDescriptor = {
  id: 'technical-events',
  name: 'Technical Events',
  apiPrefix: '/api/v1/technical-events',
  responsibility: 'Technical events listing and detail boundary',
  stageStatus: 'FOUNDATION_ONLY',
};
