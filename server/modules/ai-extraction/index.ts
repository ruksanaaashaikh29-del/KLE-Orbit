import { UserRole } from '../../shared/types.ts';
import { createFoundationModule } from '../factory.ts';

export const aiExtractionModule = createFoundationModule({
  id: 'ai-extraction',
  name: 'AI Document Extraction',
  routePrefix: '/api/v1/ai-extraction',
  responsibility: 'Poster/PDF extraction into drafts',
  mustNotOwn: 'Final approval',
  stageStatus: 'FOUNDATION_ONLY',
  requiresAuth: true,
  requiredRoles: [
    UserRole.CLUB_REPRESENTATIVE,
    UserRole.PLACEMENT_REPRESENTATIVE,
    UserRole.SUPER_ADMIN,
  ],
});
