import { UserRole } from '../../shared/types.ts';
import { createFoundationModule } from '../factory.ts';

export const placementAssistantModule = createFoundationModule({
  id: 'placement-assistant',
  name: 'Placement Assistant',
  routePrefix: '/api/v1/placement-assistant',
  responsibility: 'Answers from approved placement records',
  mustNotOwn: 'Event publishing',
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
