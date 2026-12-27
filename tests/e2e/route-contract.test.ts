import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { REGISTERED_MODULES } from '../../server/modules/registry.ts';
import { ROUTE_TABLE } from '../../src/app/routes.ts';
import { FRONTEND_MODULES } from '../../src/modules/registry.ts';

describe('E2E-REG: Stage 1 Module Parity & Route Regression Contract', () => {
  it('maintains 1:1 parity across all 16 frontend and backend module boundaries', () => {
    const backendIds = REGISTERED_MODULES.map((m) => m.descriptor.id).sort();
    const frontendIds = FRONTEND_MODULES.map((m) => m.id).sort();
    assert.equal(backendIds.length, 16);
    assert.deepEqual(frontendIds, backendIds);
  });

  it('keeps all documented frontend routes registered with explicit Back button policy', () => {
    const routeIds = ROUTE_TABLE.map((r) => r.id);
    const expected = [
      'intro',
      'login',
      'home',
      'events',
      'event-details',
      'placements',
      'placement-details',
      'announcements',
      'assistants',
      'representative',
      'admin',
      'about',
      'contact',
    ];
    for (const id of expected) {
      assert.ok(routeIds.includes(id as (typeof routeIds)[number]), `Missing route ${id}`);
    }
    const intro = ROUTE_TABLE.find((r) => r.id === 'intro');
    const login = ROUTE_TABLE.find((r) => r.id === 'login');
    assert.equal(intro?.showBackButton, false);
    assert.equal(login?.showBackButton, false);
  });
});
