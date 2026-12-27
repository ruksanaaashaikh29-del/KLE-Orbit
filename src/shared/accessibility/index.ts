/**
 * WCAG 2.2 AA accessibility helper utilities.
 */

export const MAIN_CONTENT_ID = 'main-content';

export function focusMainContent(): void {
  const target = document.getElementById(MAIN_CONTENT_ID);
  if (target) {
    target.focus({ preventScroll: false });
  }
}
