/**
 * Helper to construct consistent, isolated Stage 1 module routers.
 * Protected modules enforce backend auth/RBAC middleware before returning 501 NOT_IMPLEMENTED.
 */

import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../shared/auth.ts';
import { NotImplementedError } from '../shared/errors.ts';
import type { ModuleDescriptor } from '../shared/types.ts';

export interface BackendModuleDefinition {
  descriptor: ModuleDescriptor;
  router: Router;
}

export function createFoundationModule(descriptor: ModuleDescriptor): BackendModuleDefinition {
  const router = Router();

  const handlers: Array<(req: Request, res: Response, next: NextFunction) => void> = [];

  if (descriptor.requiresAuth) {
    handlers.push(requireAuth);
    if (descriptor.requiredRoles.length > 0) {
      handlers.push(requireRole(descriptor.requiredRoles));
    }
  }

  router.all('*', ...handlers, (_req: Request, _res: Response, next: NextFunction) => {
    next(new NotImplementedError(descriptor.id));
  });

  return { descriptor, router };
}
