import type { FrontendModuleDescriptor } from '../../shared/types/index.ts';

export const emailFrontendModule: FrontendModuleDescriptor = {
  id: 'email',
  name: 'Email Alerts',
  apiPrefix: '/api/v1/email',
  responsibility: 'Email preference and delivery status boundary',
  stageStatus: 'FOUNDATION_ONLY',
};
