import type { FrontendModuleDescriptor } from '../../shared/types/index.ts';

export const auditFrontendModule: FrontendModuleDescriptor = {
  id: 'audit',
  name: 'Audit Trail',
  apiPrefix: '/api/v1/audit',
  responsibility: 'Governance audit log viewer boundary',
  stageStatus: 'FOUNDATION_ONLY',
};
