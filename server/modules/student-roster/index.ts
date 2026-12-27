import { UserRole } from '../../shared/types.ts';
import { createFoundationModule } from '../factory.ts';

export const studentRosterModule = createFoundationModule({
  id: 'student-roster',
  name: 'Student Roster',
  routePrefix: '/api/v1/student-roster',
  responsibility: 'Restricted student academic attributes',
  mustNotOwn: 'Public event content',
  stageStatus: 'FOUNDATION_ONLY',
  requiresAuth: true,
  requiredRoles: [UserRole.SUPER_ADMIN],
});
