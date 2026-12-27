import { UserRole } from '../../shared/types.ts';
import { createFoundationModule } from '../factory.ts';

export const culturalEventsModule = createFoundationModule({
  id: 'cultural-events',
  name: 'Cultural Events',
  routePrefix: '/api/v1/cultural-events',
  responsibility: 'Cultural event rules and queries',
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
