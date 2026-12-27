import { UserRole } from '../../shared/types.ts';
import { createFoundationModule } from '../factory.ts';

export const campusEventsAssistantModule = createFoundationModule({
  id: 'campus-events-assistant',
  name: 'Campus Events Assistant',
  routePrefix: '/api/v1/campus-events-assistant',
  responsibility: 'Answers from approved event records',
  mustNotOwn: 'Placement-only answers',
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
