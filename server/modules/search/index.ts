import { UserRole } from '../../shared/types.ts';
import { createFoundationModule } from '../factory.ts';

export const searchModule = createFoundationModule({
  id: 'search',
  name: 'Search & Filtering',
  routePrefix: '/api/v1/search',
  responsibility: 'Cross-category discovery over approved records only',
  mustNotOwn: 'Unpublished draft indexing',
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
