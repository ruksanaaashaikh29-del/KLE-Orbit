/**
 * Standardised API response envelope helpers.
 */

import type { Request, Response } from 'express';
import type { ApiMeta, ApiSuccessResponse, DataSourceMode, PaginatedResult } from './types.ts';
import { getCorrelationId } from './errors.ts';

function buildMeta(req: Request, dataSourceMode: DataSourceMode): ApiMeta {
  return {
    correlationId: getCorrelationId(req),
    timestamp: new Date().toISOString(),
    dataSourceMode,
    simulated: dataSourceMode === 'mock',
  };
}

export function sendSuccess<T>(
  req: Request,
  res: Response,
  data: T,
  dataSourceMode: DataSourceMode,
  statusCode = 200,
): void {
  const payload: ApiSuccessResponse<T> = {
    success: true,
    data,
    meta: buildMeta(req, dataSourceMode),
  };
  res.status(statusCode).json(payload);
}

export function sendPaginated<T>(
  req: Request,
  res: Response,
  items: T[],
  totalItems: number,
  page: number,
  pageSize: number,
  dataSourceMode: DataSourceMode,
): void {
  const result: PaginatedResult<T> = {
    items,
    page,
    pageSize,
    totalItems,
    totalPages: Math.max(1, Math.ceil(totalItems / pageSize)),
  };
  sendSuccess(req, res, result, dataSourceMode, 200);
}
