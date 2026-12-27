import type { FrontendModuleDescriptor } from '../../shared/types/index.ts';

export const fileManagementFrontendModule: FrontendModuleDescriptor = {
  id: 'file-management',
  name: 'File Management',
  apiPrefix: '/api/v1/file-management',
  responsibility: 'Poster and PDF upload boundary',
  stageStatus: 'FOUNDATION_ONLY',
};
