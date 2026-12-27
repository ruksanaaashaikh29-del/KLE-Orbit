import { UserRole } from '../../shared/types.ts';
import { createFoundationModule } from '../factory.ts';

export const emailModule = createFoundationModule({
  id: 'email',
  name: 'Email Alerts',
  routePrefix: '/api/v1/email',
  responsibility: 'Email delivery and retry',
  mustNotOwn: 'Deciding whether content is approved',
  stageStatus: 'FOUNDATION_ONLY',
  requiresAuth: true,
  requiredRoles: [UserRole.SUPER_ADMIN],
});
