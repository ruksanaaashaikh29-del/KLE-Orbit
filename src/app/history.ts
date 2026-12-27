/**
 * Pure route matching and in-app Back navigation policy helpers.
 * Kept framework-agnostic so they can be directly unit tested with node:test.
 */

import { ROUTE_TABLE, type RouteDefinition } from './routes.ts';

export interface MatchedRoute {
  route: RouteDefinition;
  pathname: string;
  params: Record<string, string>;
}

export function normalizePathname(rawPath: string): string {
  const withoutHashOrQuery = rawPath.split('?')[0]?.split('#')[0] ?? '/';
  if (!withoutHashOrQuery || withoutHashOrQuery === '/') {
    return '/';
  }
  const trimmed = withoutHashOrQuery.replace(/\/+$/, '');
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

export function matchRoute(rawPath: string): MatchedRoute {
  const pathname = normalizePathname(rawPath);

  for (const route of ROUTE_TABLE) {
    if (route.pattern === pathname) {
      return { route, pathname, params: {} };
    }
    if (route.pattern.includes(':')) {
      const patternParts = route.pattern.split('/').filter(Boolean);
      const pathParts = pathname.split('/').filter(Boolean);
      if (patternParts.length !== pathParts.length) {
        continue;
      }
      const params: Record<string, string> = {};
      let matched = true;
      for (let i = 0; i < patternParts.length; i++) {
        const expected = patternParts[i]!;
        const actual = pathParts[i]!;
        if (expected.startsWith(':')) {
          params[expected.slice(1)] = decodeURIComponent(actual);
        } else if (expected !== actual) {
          matched = false;
          break;
        }
      }
      if (matched) {
        return { route, pathname, params };
      }
    }
  }

  const homeFallback = ROUTE_TABLE.find((item) => item.id === 'home')!;
  return { route: homeFallback, pathname: '/home', params: {} };
}

export function shouldShowBackButton(pathname: string): boolean {
  const matched = matchRoute(pathname);
  return matched.route.showBackButton;
}

export function resolveBackTarget(inAppHistory: readonly string[], currentPath: string): {
  mode: 'history' | 'fallback';
  targetPath: string;
} {
  const normalizedCurrent = normalizePathname(currentPath);
  if (inAppHistory.length >= 2) {
    const previous = inAppHistory[inAppHistory.length - 2];
    if (
      previous &&
      previous.startsWith('/') &&
      !previous.startsWith('//') &&
      previous !== normalizedCurrent &&
      previous !== '/' &&
      previous !== '/login'
    ) {
      return { mode: 'history', targetPath: previous };
    }
  }
  return { mode: 'fallback', targetPath: '/home' };
}
