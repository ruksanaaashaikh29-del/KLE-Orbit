/**
 * Repository factory.
 * Database integration is intentionally deferred until the final approved database stage.
 */

import { ServiceUnavailableError } from '../shared/errors.ts';
import { DataSourceMode } from '../shared/types.ts';
import type { RepositoryRegistry } from './interfaces.ts';
import { createMockRepositoryRegistry } from './mock/index.ts';

export interface RepositoryRegistryOptions {
  adminBootstrapStatePath?: string;
}

export function createRepositoryRegistry(
  mode: DataSourceMode,
  options: RepositoryRegistryOptions = {},
): RepositoryRegistry {
  if (mode === DataSourceMode.MOCK) {
    return createMockRepositoryRegistry(options);
  }

  throw new ServiceUnavailableError(
    'Production database mode is not connected in Stage 1. Set DATA_SOURCE_MODE=mock.',
  );
}
