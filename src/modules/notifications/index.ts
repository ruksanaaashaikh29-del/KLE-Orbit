import type { FrontendModuleDescriptor } from '../../shared/types/index.ts';

export const notificationsFrontendModule: FrontendModuleDescriptor = {
  id: 'notifications',
  name: 'Website Notifications',
  apiPrefix: '/api/v1/notifications',
  responsibility: 'In-app notification feed boundary',
  stageStatus: 'FOUNDATION_ONLY',
};
