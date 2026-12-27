/**
 * Client-side validation helpers.
 * Note: Client checks are for UX only; server-side validation remains authoritative.
 */

export function isSafeHttpOrRelativeUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) {
    return false;
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isNonEmptyText(value: string, maxLength = 500): boolean {
  return value.trim().length > 0 && value.length <= maxLength;
}
