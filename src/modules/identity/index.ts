import type { FrontendModuleDescriptor } from '../../shared/types/index.ts';

export const identityFrontendModule: FrontendModuleDescriptor = {
  id: 'identity',
  name: 'Identity & Access',
  apiPrefix: '/api/v1/identity',
  responsibility: 'Sign-in flow and session state boundary',
  stageStatus: 'FOUNDATION_ONLY',
};
