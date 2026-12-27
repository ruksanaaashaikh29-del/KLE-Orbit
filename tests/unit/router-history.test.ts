import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  matchRoute,
  normalizePathname,
  resolveBackTarget,
  shouldShowBackButton,
} from '../../src/app/history.ts';

describe('UT-NAV: Route Matching & Back Button Navigation Policy', () => {
  it('hides Back button on intro and login pages and shows it on inner pages', () => {
    assert.equal(shouldShowBackButton('/'), false);
    assert.equal(shouldShowBackButton('/login'), false);
    assert.equal(shouldShowBackButton('/home'), true);
    assert.equal(shouldShowBackButton('/events'), true);
    assert.equal(shouldShowBackButton('/events/sample-1'), true);
    assert.equal(shouldShowBackButton('/placements'), true);
    assert.equal(shouldShowBackButton('/admin'), true);
  });

  it('matches dynamic route parameters safely', () => {
    const matched = matchRoute('/events/evt-123/');
    assert.equal(matched.route.id, 'event-details');
    assert.equal(matched.params.id, 'evt-123');
    assert.equal(normalizePathname('/events/?tab=tech#top'), '/events');
  });

  it('falls back to /home when no valid in-app previous page exists', () => {
    assert.deepEqual(resolveBackTarget(['/events'], '/events'), {
      mode: 'fallback',
      targetPath: '/home',
    });
    assert.deepEqual(resolveBackTarget(['/login', '/events'], '/events'), {
      mode: 'fallback',
      targetPath: '/home',
    });
    assert.deepEqual(resolveBackTarget(['/', '/events'], '/events'), {
      mode: 'fallback',
      targetPath: '/home',
    });
  });

  it('navigates back through valid in-app history', () => {
    assert.deepEqual(resolveBackTarget(['/home', '/events', '/events/evt-1'], '/events/evt-1'), {
      mode: 'history',
      targetPath: '/events',
    });
  });
});
