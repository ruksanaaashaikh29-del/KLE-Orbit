import { UserRole } from '../../shared/types.ts';
import { createFoundationModule } from '../factory.ts';

export const announcementsModule = createFoundationModule({
  id: 'announcements',
  name: 'Announcements',
  routePrefix: '/api/v1/announcements',
  responsibility: 'Homepage announcement lifecycle',
  mustNotOwn: 'AI model execution',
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
