import type { FrontendModuleDescriptor } from '../../shared/types/index.ts';

export const collegesFrontendModule: FrontendModuleDescriptor = {
  id: 'colleges',
  name: 'College Directory',
  apiPrefix: '/api/v1/colleges',
  responsibility: 'Participating KLE colleges lookup boundary',
  stageStatus: 'FOUNDATION_ONLY',
};
