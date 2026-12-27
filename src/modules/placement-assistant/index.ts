import type { FrontendModuleDescriptor } from '../../shared/types/index.ts';

export const placementAssistantFrontendModule: FrontendModuleDescriptor = {
  id: 'placement-assistant',
  name: 'Placement Assistant',
  apiPrefix: '/api/v1/placement-assistant',
  responsibility: 'Grounded placement information assistant boundary',
  stageStatus: 'FOUNDATION_ONLY',
};
