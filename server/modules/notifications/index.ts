import { UserRole } from '../../shared/types.ts';
import { createFoundationModule } from '../factory.ts';

export const notificationsModule = createFoundationModule({
  id: 'notifications',
  name: 'Website Notifications',
  routePrefix: '/api/v1/notifications',
  responsibility: 'In-app notification records',
  mustNotOwn: 'Email provider credentials',
  stageStatus: 'FOUNDATION_ONLY',
  requiresAuth: true,
  requiredRoles: [
    UserRole.STUDENT,
    UserRole.TEACHER,
    UserRole.CLUB_REPRESENTATIVE,
    UserRole.PLACEMENT_REPRESENTATIVE,
    UserRole.SUPER_ADMIN,
  ],
});
