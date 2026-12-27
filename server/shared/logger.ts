/**
 * Centralised structured JSON logger with automatic secret/PII redaction.
 * Ensures no credentials, tokens, or passwords are written to application logs.
 */

import type { LogLevel } from './config.ts';

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const SENSITIVE_KEY_PATTERN =
  /(password|secret|token|authorization|cookie|api[-_]?key|service[-_]?role|roll[-_]?number|registration[-_]?number)/i;

export interface LogContext {
  correlationId?: string;
  module?: string;
  [key: string]: unknown;
}

export function redactSensitiveData(value: unknown, depth = 0): unknown {
  if (depth > 4) {
    return '[Truncated]';
  }
  if (value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveData(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = redactSensitiveData(entry, depth + 1);
      }
    }
    return out;
  }
  return value;
}

export class Logger {
  private readonly minPriority: number;
  private readonly sink: (line: string, level: LogLevel) => void;

  constructor(
    minLevel: LogLevel = 'info',
    sink?: (line: string, level: LogLevel) => void,
  ) {
    this.minPriority = LEVEL_PRIORITY[minLevel];
    this.sink =
      sink ??
      ((line: string, level: LogLevel) => {
        if (level === 'error') {
          console.error(line);
        } else if (level === 'warn') {
          console.warn(line);
        } else {
          console.log(line);
        }
      });
  }

  private emit(level: LogLevel, message: string, context?: LogContext): void {
    if (LEVEL_PRIORITY[level] < this.minPriority) {
      return;
    }
    const payload = {
      timestamp: new Date().toISOString(),
      level,
      message,
      ...(context ? (redactSensitiveData(context) as Record<string, unknown>) : {}),
    };
    this.sink(JSON.stringify(payload), level);
  }

  debug(message: string, context?: LogContext): void {
    this.emit('debug', message, context);
  }

  info(message: string, context?: LogContext): void {
    this.emit('info', message, context);
  }

  warn(message: string, context?: LogContext): void {
    this.emit('warn', message, context);
  }

  error(message: string, context?: LogContext): void {
    this.emit('error', message, context);
  }
}
