import { UserRole } from '../../shared/types.ts';
import { createFoundationModule } from '../factory.ts';

export const fileManagementModule = createFoundationModule({
  id: 'file-management',
  name: 'File Management',
  routePrefix: '/api/v1/file-management',
  responsibility: 'Upload, storage and file validation',
  mustNotOwn: 'Publishing decisions',
  stageStatus: 'FOUNDATION_ONLY',
  requiresAuth: true,
  requiredRoles: [
    UserRole.CLUB_REPRESENTATIVE,
    UserRole.PLACEMENT_REPRESENTATIVE,
    UserRole.SUPER_ADMIN,
  ],
});
