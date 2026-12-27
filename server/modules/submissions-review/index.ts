import { UserRole } from '../../shared/types.ts';
import { createFoundationModule } from '../factory.ts';

export const submissionsReviewModule = createFoundationModule({
  id: 'submissions-review',
  name: 'Submissions & Review',
  routePrefix: '/api/v1/submissions-review',
  responsibility: 'Submission and approval state',
  mustNotOwn: 'File parsing',
  stageStatus: 'FOUNDATION_ONLY',
  requiresAuth: true,
  requiredRoles: [
    UserRole.CLUB_REPRESENTATIVE,
    UserRole.PLACEMENT_REPRESENTATIVE,
    UserRole.SUPER_ADMIN,
  ],
});
