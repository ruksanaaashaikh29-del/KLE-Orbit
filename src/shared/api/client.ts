/**
 * Centralised HTTP API client implementing Stage 1 communication conventions:
 * - Uniform envelope parsing (ApiResponse<T>)
 * - Request timeout via AbortController
 * - Correlation ID propagation
 * - Optional in-memory Bearer token provider (never localStorage/sessionStorage)
 */

import { CLIENT_CONFIG } from '../config/index.ts';
import type { ApiErrorPayload, ApiResponse } from '../types/index.ts';

export class ApiClientError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly correlationId: string;
  readonly details?: Record<string, string>;

  constructor(statusCode: number, payload: ApiErrorPayload) {
    super(payload.message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = payload.code;
    this.correlationId = payload.correlationId;
    this.details = payload.details;
  }
}

type TokenProvider = () => string | null;

let activeTokenProvider: TokenProvider = () => null;

export function setInMemoryTokenProvider(provider: TokenProvider): void {
  activeTokenProvider = provider;
}

function createRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiResponse<T>> {
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? CLIENT_CONFIG.requestTimeoutMs,
  );

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${CLIENT_CONFIG.apiBaseUrl}${normalizedPath}`;
  const requestId = createRequestId();
  const token = activeTokenProvider();

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Request-Id': requestId,
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const response = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal ?? controller.signal,
    });

    const parsed = (await response.json()) as ApiResponse<T>;
    if (!response.ok || !parsed.success) {
      const errorPayload = !parsed.success
        ? parsed.error
        : {
            code: 'HTTP_ERROR',
            message: `Request failed with status ${response.status}.`,
            correlationId: requestId,
          };
      throw new ApiClientError(response.status, errorPayload);
    }
    return parsed;
  } catch (err) {
    if (err instanceof ApiClientError) {
      throw err;
    }
    const isAbort = err instanceof Error && err.name === 'AbortError';
    throw new ApiClientError(0, {
      code: isAbort ? 'REQUEST_TIMEOUT' : 'NETWORK_ERROR',
      message: isAbort
        ? 'The request timed out. Please try again.'
        : 'Unable to reach the server. Please check your connection.',
      correlationId: requestId,
    });
  } finally {
    clearTimeout(timeout);
  }
}

export async function apiDownloadBlob(
  path: string,
): Promise<{ blob: Blob; filename: string }> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${CLIENT_CONFIG.apiBaseUrl}${normalizedPath}`;
  const token = activeTokenProvider();
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(url, { method: 'GET', headers });
  if (!response.ok) {
    let message = `Download failed with status ${response.status}.`;
    try {
      const errJson = (await response.json()) as ApiResponse<unknown>;
      if (!errJson.success) {
        message = errJson.error.message;
      }
    } catch {
      // ignore non-JSON body
    }
    throw new ApiClientError(response.status, {
      code: 'DOWNLOAD_ERROR',
      message,
      correlationId: createRequestId(),
    });
  }

  const disposition = response.headers.get('content-disposition') ?? '';
  const match = /filename="([^"]+)"/.exec(disposition);
  const filename = match?.[1] ?? 'kle-final-selected-list';
  const blob = await response.blob();
  return { blob, filename };
}

