/**
 * Centralised server configuration loader.
 * Reads exclusively from process.env and validates safe defaults for Stage 1.
 */

import path from 'node:path';
import { AuthMode, DataSourceMode } from './types.ts';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface ServerConfig {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  appUrl: string;
  logLevel: LogLevel;
  dataSourceMode: DataSourceMode;
  authMode: AuthMode;
  corsAllowedOrigins: string[];
  bodyLimit: string;
  requestTimeoutMs: number;
  /** Server-side kill-switch for all Main Admin setup, login, and dashboard APIs. Default: false. */
  mainAdminEnabled: boolean;
  /** Server-only one-time secret required to claim the first and only Main Admin account. */
  firstAdminSetupSecret: string | null;
  /** Server-only state file path (outside public/ and dist/) for persisting first-admin lock across restarts. */
  adminBootstrapStatePath: string;
  /** Read-only flags indicating whether external integrations are configured. */
  integrations: {
    geminiConfigured: boolean;
    supabaseConfigured: boolean;
    emailConfigured: boolean;
  };
}

const VALID_LOG_LEVELS: ReadonlySet<string> = new Set(['debug', 'info', 'warn', 'error']);

function parsePort(raw: string | undefined): number {
  const parsed = Number.parseInt(raw ?? '3000', 10);
  if (Number.isNaN(parsed) || parsed < 1 || parsed > 65535) {
    return 3000;
  }
  return parsed;
}

function parseLogLevel(raw: string | undefined): LogLevel {
  const normalized = (raw ?? 'info').toLowerCase();
  return VALID_LOG_LEVELS.has(normalized) ? (normalized as LogLevel) : 'info';
}

function parseNodeEnv(raw: string | undefined): 'development' | 'test' | 'production' {
  if (raw === 'production' || raw === 'test') {
    return raw;
  }
  return 'development';
}

function parseDataSourceMode(raw: string | undefined): DataSourceMode {
  return raw?.toLowerCase() === DataSourceMode.DATABASE
    ? DataSourceMode.DATABASE
    : DataSourceMode.MOCK;
}

function parseAuthMode(raw: string | undefined): AuthMode {
  return raw?.toLowerCase() === AuthMode.INSTITUTIONAL
    ? AuthMode.INSTITUTIONAL
    : AuthMode.MOCK;
}

function parseOrigins(raw: string | undefined): string[] {
  if (!raw) {
    return [];
  }
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter((item) => {
      try {
        const url = new URL(item);
        return url.protocol === 'http:' || url.protocol === 'https:';
      } catch {
        return false;
      }
    });
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const port = parsePort(env.PORT);
  return {
    nodeEnv: parseNodeEnv(env.NODE_ENV),
    port,
    appUrl: env.APP_URL?.trim() || `http://localhost:${port}`,
    logLevel: parseLogLevel(env.LOG_LEVEL),
    dataSourceMode: parseDataSourceMode(env.DATA_SOURCE_MODE),
    authMode: parseAuthMode(env.AUTH_MODE),
    corsAllowedOrigins: parseOrigins(env.CORS_ALLOWED_ORIGINS),
    bodyLimit: '1mb',
    requestTimeoutMs: 15_000,
    mainAdminEnabled: env.ENABLE_MAIN_ADMIN?.trim().toLowerCase() === 'true',
    firstAdminSetupSecret: env.FIRST_ADMIN_SETUP_SECRET?.trim() || null,
    adminBootstrapStatePath:
      env.ADMIN_BOOTSTRAP_STATE_PATH?.trim() || path.resolve('.data', 'main-admin-state.json'),
    integrations: {
      geminiConfigured: Boolean(env.GEMINI_API_KEY?.trim()),
      supabaseConfigured: Boolean(
        env.SUPABASE_URL?.trim() && env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
      ),
      emailConfigured: Boolean(env.EMAIL_PROVIDER_API_KEY?.trim()),
    },
  };
}
