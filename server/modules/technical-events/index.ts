import { UserRole } from '../../shared/types.ts';
import { createFoundationModule } from '../factory.ts';

export const technicalEventsModule = createFoundationModule({
  id: 'technical-events',
  name: 'Technical Events',
  routePrefix: '/api/v1/technical-events',
  responsibility: 'Technical event rules and queries',
  mustNotOwn: 'Placement outcomes',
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
