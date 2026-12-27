/**
 * Security middleware foundations aligned with OWASP ASVS 5.0.0 and iframe runtime constraints.
 */

import crypto from 'node:crypto';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import type { ServerConfig } from './config.ts';
import type { Logger } from './logger.ts';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      localsCorrelationId?: string;
    }
  }
}

const VALID_REQUEST_ID = /^[a-zA-Z0-9_-]{8,64}$/;

export function correlationIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header('x-request-id');
  const correlationId =
    incoming && VALID_REQUEST_ID.test(incoming) ? incoming : crypto.randomUUID();
  req.localsCorrelationId = correlationId;
  res.setHeader('X-Request-Id', correlationId);
  next();
}

export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  // Note: X-Frame-Options is intentionally omitted so embedded preview iframes continue to function.
  res.removeHeader('X-Powered-By');
  next();
}

export function createCorsMiddleware(config: ServerConfig) {
  const allowedSet = new Set(config.corsAllowedOrigins);
  return (req: Request, res: Response, next: NextFunction): void => {
    const origin = req.header('origin');
    if (origin && allowedSet.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type,Authorization,X-Request-Id',
      );
      res.setHeader('Access-Control-Max-Age', '600');
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  };
}

export function createRequestLoggerMiddleware(logger: Logger) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const startedAt = Date.now();
    res.on('finish', () => {
      if (!req.path.startsWith('/api/')) {
        return;
      }
      logger.info('HTTP request completed', {
        correlationId: req.localsCorrelationId,
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        durationMs: Date.now() - startedAt,
      });
    });
    next();
  };
}

/**
 * Resolves a candidate relative path within a base directory and rejects traversal attempts.
 */
export function resolveSafePath(baseDir: string, userRelativePath: string): string | null {
  const resolvedBase = path.resolve(baseDir);
  const candidate = path.resolve(resolvedBase, userRelativePath);
  if (candidate === resolvedBase || candidate.startsWith(resolvedBase + path.sep)) {
    return candidate;
  }
  return null;
}
