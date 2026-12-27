/**
 * Centralised error classes and Express error-handling middleware.
 * Ensures consistent JSON error envelopes and prevents leaking internal stack traces.
 */

import type { NextFunction, Request, Response } from 'express';
import type { Logger } from './logger.ts';
import type { ApiErrorResponse } from './types.ts';

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: Record<string, string>;
  readonly isOperational: boolean;

  constructor(
    message: string,
    statusCode: number,
    code: string,
    details?: Record<string, string>,
    isOperational = true,
  ) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = isOperational;
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: Record<string, string>) {
    super(message, 400, 'VALIDATION_ERROR', details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication is required to access this resource.') {
    super(message, 401, 'UNAUTHORIZED');
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to perform this action.') {
    super(message, 403, 'FORBIDDEN');
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Requested resource was not found.') {
    super(message, 404, 'NOT_FOUND');
  }
}

export class ConflictError extends AppError {
  constructor(message: string, details?: Record<string, string>) {
    super(message, 409, 'CONFLICT', details);
  }
}

export class NotImplementedError extends AppError {
  constructor(moduleName: string) {
    super(
      `Module "${moduleName}" boundary is established in Stage 1. Business logic is not implemented yet.`,
      501,
      'NOT_IMPLEMENTED',
    );
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message = 'Service is temporarily unavailable.') {
    super(message, 503, 'SERVICE_UNAVAILABLE');
  }
}

export function getCorrelationId(req: Request): string {
  return (req.localsCorrelationId as string | undefined) ?? 'unknown';
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new NotFoundError(`No API route found for ${req.method} ${req.path}.`));
}

export function createErrorHandler(logger: Logger) {
  return (err: unknown, req: Request, res: Response, _next: NextFunction): void => {
    const correlationId = getCorrelationId(req);

    if (err instanceof AppError) {
      if (err.statusCode >= 500 && err.code !== 'NOT_IMPLEMENTED') {
        logger.error(err.message, {
          correlationId,
          code: err.code,
          statusCode: err.statusCode,
          method: req.method,
          path: req.path,
        });
      } else {
        logger.warn(err.message, {
          correlationId,
          code: err.code,
          statusCode: err.statusCode,
          method: req.method,
          path: req.path,
        });
      }

      const body: ApiErrorResponse = {
        success: false,
        error: {
          code: err.code,
          message: err.message,
          correlationId,
          ...(err.details ? { details: err.details } : {}),
        },
      };
      res.status(err.statusCode).json(body);
      return;
    }

    // Handle Express body-parser client errors cleanly with 4xx instead of 500.
    if (err && typeof err === 'object') {
      const parserErr = err as { type?: unknown; status?: unknown; statusCode?: unknown };
      const rawStatus = parserErr.status ?? parserErr.statusCode;
      if (parserErr.type === 'entity.parse.failed' || rawStatus === 400) {
        logger.warn('Malformed JSON request body', {
          correlationId,
          method: req.method,
          path: req.path,
        });
        const body: ApiErrorResponse = {
          success: false,
          error: {
            code: 'INVALID_JSON',
            message: 'Request body must be valid JSON.',
            correlationId,
          },
        };
        res.status(400).json(body);
        return;
      }
      if (parserErr.type === 'entity.too.large' || rawStatus === 413) {
        logger.warn('Request payload exceeded configured limit', {
          correlationId,
          method: req.method,
          path: req.path,
        });
        const body: ApiErrorResponse = {
          success: false,
          error: {
            code: 'PAYLOAD_TOO_LARGE',
            message: 'Request body exceeds the maximum allowed size.',
            correlationId,
          },
        };
        res.status(413).json(body);
        return;
      }
    }

    const unexpectedMessage = err instanceof Error ? err.message : 'Unexpected server error';
    logger.error('Unhandled server error', {
      correlationId,
      method: req.method,
      path: req.path,
      reason: unexpectedMessage,
    });

    const body: ApiErrorResponse = {
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred. Please reference the correlation ID if contacting support.',
        correlationId,
      },
    };
    res.status(500).json(body);
  };
}
