import type { FrontendModuleDescriptor } from '../../shared/types/index.ts';

export const culturalEventsFrontendModule: FrontendModuleDescriptor = {
  id: 'cultural-events',
  name: 'Cultural Events',
  apiPrefix: '/api/v1/cultural-events',
  responsibility: 'Cultural events listing and detail boundary',
  stageStatus: 'FOUNDATION_ONLY',
};
