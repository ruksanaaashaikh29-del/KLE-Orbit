import type { FrontendModuleDescriptor } from '../../shared/types/index.ts';

export const submissionsReviewFrontendModule: FrontendModuleDescriptor = {
  id: 'submissions-review',
  name: 'Submissions & Review',
  apiPrefix: '/api/v1/submissions-review',
  responsibility: 'Draft submission and human review workflow boundary',
  stageStatus: 'FOUNDATION_ONLY',
};
