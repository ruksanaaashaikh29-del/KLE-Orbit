import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createApiApp } from '../../server.ts';
import { loadConfig } from '../../server/shared/config.ts';
import { Logger } from '../../server/shared/logger.ts';
import { AccountStatus, CategoryScope, UserRole } from '../../server/shared/types.ts';

let server: http.Server;
let baseUrl: string;

before(async () => {
  const { app } = createApiApp({
    config: loadConfig({ NODE_ENV: 'test', DATA_SOURCE_MODE: 'mock', LOG_LEVEL: 'error' }),
    logger: new Logger('error', () => {}),
    sessionResolver: {
      resolve(req) {
        if (req.header('x-test-student-session') === 'valid-mock-student') {
          return {
            userId: 'test-student-1',
            email: 'test-student@kle-sample.edu',
            collegeId: 'sample-college-a',
            displayName: 'Test Student',
            accountStatus: AccountStatus.ACTIVE,
            roles: [
              {
                role: UserRole.STUDENT,
                collegeId: 'sample-college-a',
                categoryScope: CategoryScope.PLATFORM_WIDE,
              },
            ],
            isSimulated: true,
          };
        }
        return null;
      },
    },
  });

  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('IT-API: Stage 1 Express Foundation Endpoints', () => {
  it('returns healthy status envelope and correlation ID from /api/v1/health', async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { 'X-Request-Id': 'req-integration-test-01' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-request-id'), 'req-integration-test-01');
    const body = (await res.json()) as {
      success: boolean;
      data: { status: string; databaseConnected: boolean; registeredModules: number };
      meta: { correlationId: string; simulated: boolean };
    };
    assert.equal(body.success, true);
    assert.equal(body.data.status, 'ok');
    assert.equal(body.data.databaseConnected, false);
    assert.equal(body.data.registeredModules, 16);
    assert.equal(body.meta.simulated, true);
  });

  it('lists all 16 registered backend modules from /api/v1/meta/modules', async () => {
    const res = await fetch(`${baseUrl}/api/v1/meta/modules`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      success: boolean;
      data: { modules: Array<{ id: string; stageStatus: string }> };
    };
    assert.equal(body.success, true);
    assert.equal(body.data.modules.length, 16);
    assert.equal(
      body.data.modules.every((m) => m.stageStatus === 'FOUNDATION_ONLY'),
      true,
    );
  });

  it('returns 501 NOT_IMPLEMENTED for authenticated access to unimplemented Stage 1 feature module', async () => {
    const res = await fetch(`${baseUrl}/api/v1/technical-events`, {
      headers: { 'x-test-student-session': 'valid-mock-student' },
    });
    assert.equal(res.status, 501);
    const body = (await res.json()) as { success: boolean; error: { code: string } };
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'NOT_IMPLEMENTED');
  });

  it('returns structured 404 envelope for unknown API routes', async () => {
    const res = await fetch(`${baseUrl}/api/v1/does-not-exist`);
    assert.equal(res.status, 404);
    const body = (await res.json()) as {
      success: boolean;
      error: { code: string; correlationId: string };
    };
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'NOT_FOUND');
    assert.ok(body.error.correlationId.length > 0);
  });
});
