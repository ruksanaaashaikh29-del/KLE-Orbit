import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  matchRoute,
  normalizePathname,
  resolveBackTarget,
  type MatchedRoute,
} from './history.ts';

interface RouterContextValue {
  current: MatchedRoute;
  inAppHistory: readonly string[];
  navigate: (to: string, options?: { replace?: boolean }) => void;
  goBack: () => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

export function RouterProvider({ children }: { children: ReactNode }) {
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? normalizePathname(window.location.pathname) : '/',
  );
  const [inAppHistory, setInAppHistory] = useState<string[]>(() => [
    typeof window !== 'undefined' ? normalizePathname(window.location.pathname) : '/',
  ]);

  useEffect(() => {
    const handlePopState = () => {
      const nextPath = normalizePathname(window.location.pathname);
      setPathname(nextPath);
      setInAppHistory((prev) => {
        if (prev.length >= 2 && prev[prev.length - 2] === nextPath) {
          return prev.slice(0, -1);
        }
        if (prev[prev.length - 1] === nextPath) {
          return prev;
        }
        return [...prev, nextPath];
      });
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((to: string, options?: { replace?: boolean }) => {
    const safeTarget = to.startsWith('/') && !to.startsWith('//') ? normalizePathname(to) : '/home';
    if (typeof window !== 'undefined') {
      if (options?.replace) {
        window.history.replaceState({ kleInApp: true }, '', safeTarget);
      } else if (normalizePathname(window.location.pathname) !== safeTarget) {
        window.history.pushState({ kleInApp: true }, '', safeTarget);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    setPathname(safeTarget);
    setInAppHistory((prev) => {
      if (options?.replace) {
        return [...prev.slice(0, -1), safeTarget];
      }
      if (prev[prev.length - 1] === safeTarget) {
        return prev;
      }
      return [...prev, safeTarget];
    });
  }, []);

  const goBack = useCallback(() => {
    const resolution = resolveBackTarget(inAppHistory, pathname);
    if (resolution.mode === 'history' && typeof window !== 'undefined') {
      window.history.back();
      return;
    }
    navigate(resolution.targetPath, { replace: false });
  }, [inAppHistory, pathname, navigate]);

  const current = useMemo(() => matchRoute(pathname), [pathname]);

  const value = useMemo<RouterContextValue>(
    () => ({ current, inAppHistory, navigate, goBack }),
    [current, inAppHistory, navigate, goBack],
  );

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) {
    throw new Error('useRouter must be used inside RouterProvider');
  }
  return ctx;
}
