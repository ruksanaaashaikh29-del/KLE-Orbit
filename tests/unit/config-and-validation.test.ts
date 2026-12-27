import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadConfig } from '../../server/shared/config.ts';
import { Logger, redactSensitiveData } from '../../server/shared/logger.ts';
import { AuthMode, DataSourceMode, UserRole } from '../../server/shared/types.ts';
import {
  isEnumValue,
  isNonEmptyString,
  isSafeHttpUrl,
  isValidId,
  parsePagination,
} from '../../server/shared/validation.ts';
import { isSafeHttpOrRelativeUrl } from '../../src/shared/validation/index.ts';

describe('UT-CFG: Configuration and Logger', () => {
  it('loads safe Stage 1 defaults when environment variables are unset', () => {
    const cfg = loadConfig({});
    assert.equal(cfg.port, 3000);
    assert.equal(cfg.dataSourceMode, DataSourceMode.MOCK);
    assert.equal(cfg.authMode, AuthMode.MOCK);
    assert.equal(cfg.logLevel, 'info');
    assert.deepEqual(cfg.corsAllowedOrigins, []);
  });

  it('rejects invalid port and non-http CORS origins', () => {
    const cfg = loadConfig({
      PORT: '99999',
      CORS_ALLOWED_ORIGINS: 'javascript:alert(1),https://kle.example.edu,invalid-url',
    });
    assert.equal(cfg.port, 3000);
    assert.deepEqual(cfg.corsAllowedOrigins, ['https://kle.example.edu']);
  });

  it('redacts secrets, tokens, and roll numbers in structured logs', () => {
    const lines: string[] = [];
    const logger = new Logger('debug', (line) => lines.push(line));
    logger.info('Audit test', {
      password: 'secret-value',
      apiKey: 'abc',
      rollNumber: '01FE22BCS001',
      nested: { authorization: 'Bearer xyz', safe: 'ok' },
    });
    assert.equal(lines.length, 1);
    const parsed = JSON.parse(lines[0]!) as Record<string, unknown>;
    assert.equal(parsed.password, '[REDACTED]');
    assert.equal(parsed.apiKey, '[REDACTED]');
    assert.equal(parsed.rollNumber, '[REDACTED]');
    assert.deepEqual(parsed.nested, { authorization: '[REDACTED]', safe: 'ok' });
    assert.equal(redactSensitiveData('plain'), 'plain');
  });
});

describe('UT-VAL: Validation Helpers', () => {
  it('validates IDs and non-empty strings with boundary checks', () => {
    assert.equal(isValidId('event_01-a'), true);
    assert.equal(isValidId('../etc/passwd'), false);
    assert.equal(isValidId(''), false);
    assert.equal(isNonEmptyString('KLE'), true);
    assert.equal(isNonEmptyString('   '), false);
    assert.equal(isNonEmptyString('a'.repeat(501), 500), false);
  });

  it('blocks unsafe URL schemes on server and client', () => {
    assert.equal(isSafeHttpUrl('https://example.edu/notice'), true);
    assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
    assert.equal(isSafeHttpUrl('data:text/html,<h1>hi</h1>'), false);
    assert.equal(isSafeHttpOrRelativeUrl('/events'), true);
    assert.equal(isSafeHttpOrRelativeUrl('//evil.example'), false);
    assert.equal(isSafeHttpOrRelativeUrl('javascript:void(0)'), false);
  });

  it('validates PRD role enum membership and clamps pagination bounds', () => {
    assert.equal(isEnumValue(UserRole, 'STUDENT'), true);
    assert.equal(isEnumValue(UserRole, 'SUPER_ADMIN'), true);
    assert.equal(isEnumValue(UserRole, 'PRINCIPAL'), false);
    assert.deepEqual(parsePagination('0', '500', 50), { page: 1, pageSize: 50 });
    assert.deepEqual(parsePagination('2', '10', 50), { page: 2, pageSize: 10 });
  });
});
