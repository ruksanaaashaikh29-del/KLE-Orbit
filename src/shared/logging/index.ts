/**
 * Safe client logger that avoids leaking tokens or noisy debug logs in production.
 */

export const clientLogger = {
  warn(message: string, context?: Record<string, string | number | boolean>): void {
    if (import.meta.env.DEV) {
      console.warn(`[KLE Connect] ${message}`, context ?? '');
    }
  },
  error(message: string, context?: Record<string, string | number | boolean>): void {
    console.error(`[KLE Connect] ${message}`, context ?? '');
  },
};
