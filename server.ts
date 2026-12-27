/**
 * KLE Connect — Express Server Entry Point (Stage 1 Infrastructure Foundation)
 *
 * Responsibilities:
 * - Mount security, correlation ID, CORS, JSON parsing, logging, and error-handling middleware
 * - Expose /api/v1/health and /api/v1/meta/modules
 * - Mount all 16 isolated feature module routers with backend auth/RBAC boundaries
 * - Serve Vite dev middleware in development or static dist/ assets in production
 *
 * No database is connected in Stage 1 (uses DATA_SOURCE_MODE=mock repository registry).
 */

import dotenv from 'dotenv';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sendSuccess } from './server/shared/api-response.ts';
import {
  attachPrincipal,
  InMemorySessionStore,
  type SessionResolver,
} from './server/shared/auth.ts';
import { loadConfig, type ServerConfig } from './server/shared/config.ts';
import { createErrorHandler, notFoundHandler } from './server/shared/errors.ts';
import { Logger } from './server/shared/logger.ts';
import {
  correlationIdMiddleware,
  createCorsMiddleware,
  createRequestLoggerMiddleware,
  securityHeadersMiddleware,
} from './server/shared/security.ts';
import { createChatbotRouter } from './server/modules/chatbot/index.ts';
import { createEventDiscoveryRouter } from './server/modules/event-discovery/index.ts';
import { createEventRegistrationRouter } from './server/modules/event-registration/index.ts';
import { createEventWorkflowRouters } from './server/modules/event-workflow/index.ts';
import {
  createMainAdminRouter,
  createPrincipalDashboardRouter,
  createProfessorManagementRouter,
} from './server/modules/governance/index.ts';
import { createIdentityModule } from './server/modules/identity/index.ts';
import { createPlacementsRouter } from './server/modules/placements/index.ts';
import { REGISTERED_MODULES } from './server/modules/registry.ts';
import { createRepositoryRegistry } from './server/repositories/index.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface AppFactoryOptions {
  config?: ServerConfig;
  logger?: Logger;
  sessionResolver?: SessionResolver;
}

export function createApiApp(options: AppFactoryOptions = {}) {
  const config = options.config ?? loadConfig();
  const logger = options.logger ?? new Logger(config.logLevel);
  // Fail-closed if an unconfigured database mode is requested.
  const repositories = createRepositoryRegistry(config.dataSourceMode, {
    adminBootstrapStatePath: config.adminBootstrapStatePath,
  });
  const sessionStore = new InMemorySessionStore();

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(correlationIdMiddleware);
  app.use(securityHeadersMiddleware);
  app.use(createCorsMiddleware(config));
  app.use(express.json({ limit: config.bodyLimit }));
  app.use(createRequestLoggerMiddleware(logger));
  app.use(attachPrincipal(config, options.sessionResolver ?? sessionStore));

  // Public health check (no secrets, no PII, no internal stack paths)
  app.get('/api/v1/health', (req, res) => {
    sendSuccess(
      req,
      res,
      {
        status: 'ok',
        service: 'kle-connect-api',
        stage: 'stage-3-auth-mock',
        dataSourceMode: repositories.mode,
        databaseConnected: false,
        authMode: config.authMode,
        registeredModules: REGISTERED_MODULES.length,
      },
      config.dataSourceMode,
    );
  });

  // Public structural module inventory for foundation verification
  app.get('/api/v1/meta/modules', (req, res) => {
    sendSuccess(
      req,
      res,
      {
        modules: REGISTERED_MODULES.map((mod) => ({
          id: mod.descriptor.id,
          name: mod.descriptor.name,
          routePrefix: mod.descriptor.routePrefix,
          stageStatus: mod.descriptor.stageStatus,
          requiresAuth: mod.descriptor.requiresAuth,
        })),
      },
      config.dataSourceMode,
    );
  });

  // Mount Stage 7 Event Management, Principal Approval & Notifications routers
  const workflowRouters = createEventWorkflowRouters(repositories, config.dataSourceMode);

  // Mount all 16 isolated backend module boundaries (identity, notifications, and placements use wired routers)
  const wiredIdentity = createIdentityModule(repositories, sessionStore, config.dataSourceMode, {
    mainAdminEnabled: config.mainAdminEnabled,
    firstAdminSetupSecret: config.firstAdminSetupSecret,
  });
  const wiredPlacementsRouter = createPlacementsRouter(repositories, config.dataSourceMode);
  for (const mod of REGISTERED_MODULES) {
    if (mod.descriptor.id === 'identity') {
      app.use(wiredIdentity.descriptor.routePrefix, wiredIdentity.router);
    } else if (mod.descriptor.id === 'notifications') {
      app.use(mod.descriptor.routePrefix, workflowRouters.notificationsRouter);
    } else if (mod.descriptor.id === 'placements') {
      app.use(mod.descriptor.routePrefix, wiredPlacementsRouter);
    } else {
      app.use(mod.descriptor.routePrefix, mod.router);
    }
  }

  app.use('/api/v1/events/posters', workflowRouters.posterReadRouter);
  app.use('/api/v1/professor', workflowRouters.professorRouter);
  app.use('/api/v1/principal', workflowRouters.principalRouter);

  // Mount single-college 4-role governance routers
  app.use(
    '/api/v1/admin',
    createMainAdminRouter(repositories, sessionStore, config.dataSourceMode, {
      mainAdminEnabled: config.mainAdminEnabled,
    }),
  );
  app.use(
    '/api/v1/principal-dashboard',
    createPrincipalDashboardRouter(repositories, sessionStore, config.dataSourceMode),
  );
  app.use(
    '/api/v1/professor-manage',
    createProfessorManagementRouter(repositories, sessionStore, config.dataSourceMode),
  );

  // Mount unified Stage 5 Event Discovery & Details router (published-only visibility)
  app.use('/api/v1/events', createEventDiscoveryRouter(repositories, config.dataSourceMode));

  // Mount Stage 8 & 9 Event Registration, Shortlisting & Export router (v2.0 internal mock persistence)
  app.use(
    '/api/v1/registrations',
    createEventRegistrationRouter(repositories, config.dataSourceMode),
  );

  // Mount Stage 13 read-only Student AI Chatbot (mock grounded provider)
  app.use('/api/v1/chatbot', createChatbotRouter(repositories, config.dataSourceMode));

  // Catch unmatched API routes with structured 404 envelope
  app.use('/api', notFoundHandler);

  // Centralised error handler
  app.use(createErrorHandler(logger));

  return { app, config, logger, repositories };
}

async function startServer(): Promise<void> {
  const { app, config, logger } = createApiApp();

  if (config.nodeEnv !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req, res) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({
            success: false,
            error: {
              code: 'NOT_FOUND',
              message: 'API route not found.',
              correlationId: req.localsCorrelationId ?? 'unknown',
            },
          });
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(config.port, '0.0.0.0', () => {
    logger.info('KLE Connect server started', {
      port: config.port,
      nodeEnv: config.nodeEnv,
      dataSourceMode: config.dataSourceMode,
      authMode: config.authMode,
      registeredModules: REGISTERED_MODULES.length,
    });
  });
}

const isDirectEntry =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectEntry) {
  startServer().catch((err) => {
    console.error('Failed to start KLE Connect server:', err);
    process.exit(1);
  });
}
