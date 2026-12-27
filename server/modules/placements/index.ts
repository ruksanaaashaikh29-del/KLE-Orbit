import { createFoundationModule } from '../factory.ts';
import { UserRole } from '../../shared/types.ts';
export { createPlacementsRouter } from './router.ts';

export const placementsModule = createFoundationModule({
  id: 'placements',
  name: 'Placement Information',
  routePrefix: '/api/v1/placements',
  responsibility: 'Owns placement drives, company details, hiring stages, and authorised placement outcomes.',
  mustNotOwn: 'Technical/cultural event workflows, job applications, or private student documents.',
  stageStatus: 'FOUNDATION_ONLY',
  requiredRoles: [
    UserRole.STUDENT,
    UserRole.PLACEMENT_REPRESENTATIVE,
    UserRole.SUPER_ADMIN,
  ],
  requiresAuth: true,
});
