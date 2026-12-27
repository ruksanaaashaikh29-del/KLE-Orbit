import { UserRole } from '../../shared/types.ts';
import { createFoundationModule } from '../factory.ts';

export const collegesModule = createFoundationModule({
  id: 'colleges',
  name: 'College Directory',
  routePrefix: '/api/v1/colleges',
  responsibility: 'Official KLE college directory',
  mustNotOwn: 'User credentials',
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
