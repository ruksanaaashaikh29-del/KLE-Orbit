import type { FrontendModuleDescriptor } from '../../shared/types/index.ts';

export const announcementsFrontendModule: FrontendModuleDescriptor = {
  id: 'announcements',
  name: 'Announcements',
  apiPrefix: '/api/v1/announcements',
  responsibility: 'Priority announcement slider and archive boundary',
  stageStatus: 'FOUNDATION_ONLY',
};
