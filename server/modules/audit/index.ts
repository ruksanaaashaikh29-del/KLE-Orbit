import { UserRole } from '../../shared/types.ts';
import { createFoundationModule } from '../factory.ts';

export const auditModule = createFoundationModule({
  id: 'audit',
  name: 'Audit Trail',
  routePrefix: '/api/v1/audit',
  responsibility: 'Append-only audit records',
  mustNotOwn: 'Editing business records',
  stageStatus: 'FOUNDATION_ONLY',
  requiresAuth: true,
  requiredRoles: [UserRole.SUPER_ADMIN],
});
