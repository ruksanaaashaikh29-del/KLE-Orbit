import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createRepositoryRegistry } from '../../server/repositories/index.ts';
import { ServiceUnavailableError } from '../../server/shared/errors.ts';
import {
  CategoryScope,
  DataSourceMode,
  OutcomeDisclosureStatus,
  UserRole,
} from '../../server/shared/types.ts';

describe('UT-REPO: Repository Interfaces & Mock Implementation', () => {
  it('returns clearly labelled synthetic sample records in mock mode', async () => {
    const repos = createRepositoryRegistry(DataSourceMode.MOCK);
    assert.equal(repos.mode, 'mock');

    const colleges = await repos.colleges.listActive();
    assert.ok(colleges.length > 0);
    assert.equal(colleges.every((c) => c.isSyntheticSample), true);

    const techEvents = await repos.events.listPublishedByCategory(CategoryScope.TECHNICAL);
    const cultEvents = await repos.events.listPublishedByCategory(CategoryScope.CULTURAL);
    assert.ok(techEvents.length > 0);
    assert.ok(cultEvents.length > 0);
    assert.equal(techEvents.every((e) => e.category === CategoryScope.TECHNICAL), true);
    assert.equal(cultEvents.every((e) => e.category === CategoryScope.CULTURAL), true);
  });

  it('excludes event registration deadline/link fields from EventRecord contract', async () => {
    const repos = createRepositoryRegistry(DataSourceMode.MOCK);
    const event = await repos.events.findById('sample-tech-001');
    assert.ok(event);
    assert.equal('registrationDeadline' in event, false);
    assert.equal('registrationLink' in event, false);
    assert.equal('registrationUrl' in event, false);
  });

  it('returns only anonymised / aggregate placement outcomes by default', async () => {
    const repos = createRepositoryRegistry(DataSourceMode.MOCK);
    const outcomes = await repos.placements.listPublicOutcomes();
    assert.ok(outcomes.length > 0);
    for (const outcome of outcomes) {
      assert.equal(outcome.disclosureStatus, OutcomeDisclosureStatus.ANONYMISED);
      assert.equal('studentName' in outcome, false);
    }
  });

  it('supports append-only mock audit logging', async () => {
    const repos = createRepositoryRegistry(DataSourceMode.MOCK);
    await repos.auditLogs.append({
      actorUserId: 'admin-sample',
      actorRole: UserRole.SUPER_ADMIN,
      action: 'CREATE_FOUNDATION',
      entityType: 'SYSTEM',
      entityId: 'stage-1',
      summary: 'Test audit entry',
    });
    const recent = await repos.auditLogs.listRecent(10);
    assert.equal(recent.length, 1);
    assert.equal(recent[0]!.action, 'CREATE_FOUNDATION');
  });

  it('fails closed if database mode is requested in Stage 1', () => {
    assert.throws(
      () => createRepositoryRegistry(DataSourceMode.DATABASE),
      (err: unknown) => err instanceof ServiceUnavailableError && err.statusCode === 503,
    );
  });
});
