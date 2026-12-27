import type { FrontendModuleDescriptor } from '../../shared/types/index.ts';

export const aiExtractionFrontendModule: FrontendModuleDescriptor = {
  id: 'ai-extraction',
  name: 'AI Document Extraction',
  apiPrefix: '/api/v1/ai-extraction',
  responsibility: 'Draft extraction review boundary',
  stageStatus: 'FOUNDATION_ONLY',
};
