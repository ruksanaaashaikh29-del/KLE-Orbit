import type { FrontendModuleDescriptor } from '../../shared/types/index.ts';

export const placementsFrontendModule: FrontendModuleDescriptor = {
  id: 'placements',
  name: 'Placement Information',
  apiPrefix: '/api/v1/placements',
  responsibility: 'Drives, hiring stages, and anonymised outcomes boundary',
  stageStatus: 'FOUNDATION_ONLY',
};
