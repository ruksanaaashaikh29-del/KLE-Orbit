/**
 * Shared input validation utilities aligned with OWASP ASVS 5.0.0.
 * All incoming request parameters must be treated as untrusted input.
 */

import type { PaginationParams } from './types.ts';

const SAFE_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/;

export function isNonEmptyString(value: unknown, maxLength = 500): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLength;
}

export function isValidId(value: unknown): value is string {
  return typeof value === 'string' && SAFE_ID_PATTERN.test(value);
}

export function isSafeHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return false;
  }
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isEnumValue<T extends Record<string, string>>(
  enumObj: T,
  value: unknown,
): value is T[keyof T] {
  return typeof value === 'string' && Object.values(enumObj).includes(value);
}

export function parsePagination(
  rawPage: unknown,
  rawPageSize: unknown,
  maxPageSize = 50,
): PaginationParams {
  const pageNum = typeof rawPage === 'string' ? Number.parseInt(rawPage, 10) : 1;
  const sizeNum = typeof rawPageSize === 'string' ? Number.parseInt(rawPageSize, 10) : 20;

  const page = Number.isInteger(pageNum) && pageNum >= 1 ? pageNum : 1;
  const pageSize =
    Number.isInteger(sizeNum) && sizeNum >= 1
      ? Math.min(sizeNum, maxPageSize)
      : 20;

  return { page, pageSize };
}
