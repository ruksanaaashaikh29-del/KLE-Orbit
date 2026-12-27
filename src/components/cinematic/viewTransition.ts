import { flushSync } from 'react-dom';

/**
 * Graceful wrapper around the native View Transitions API using flushSync so
 * shared-element poster flights from FeaturedEventCard to EventDetailsPage
 * capture crisp before/after snapshots without blocking unsupported browsers.
 */
export function navigateWithViewTransition(run: () => void): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    run();
    return;
  }

  const prefersReduced =
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const docWithVT = document as Document & {
    startViewTransition?: (cb: () => void) => { finished: Promise<void> };
  };

  if (prefersReduced || typeof docWithVT.startViewTransition !== 'function') {
    run();
    return;
  }

  docWithVT.startViewTransition(() => {
    flushSync(() => {
      run();
    });
  });
}

export function eventPosterTransitionStyle(eventId: string): { viewTransitionName: string } {
  const safe = eventId.replace(/[^a-zA-Z0-9_-]/g, '-');
  return { viewTransitionName: `kle-event-poster-${safe}` };
}
