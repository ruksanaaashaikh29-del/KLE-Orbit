import type { FrontendModuleDescriptor } from '../../shared/types/index.ts';

export const searchFrontendModule: FrontendModuleDescriptor = {
  id: 'search',
  name: 'Search & Filtering',
  apiPrefix: '/api/v1/search',
  responsibility: 'Cross-college search and filter boundary',
  stageStatus: 'FOUNDATION_ONLY',
};
