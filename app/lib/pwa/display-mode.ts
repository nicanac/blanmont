/**
 * Is the site running as the installed phone app (docs/pwa.md)? Browser only.
 * `display-mode: standalone` covers Android, desktop and recent iOS; `navigator.standalone` covers
 * older iOS home-screen apps.
 */

const STANDALONE = '(display-mode: standalone)';

export function isStandaloneDisplay(win: Window = window): boolean {
  try {
    return (
      win.matchMedia(STANDALONE).matches ||
      (win.navigator as Navigator & { standalone?: boolean }).standalone === true
    );
  } catch {
    return false;
  }
}

/** Calls `listener` when the display mode changes (the app window is opened from a browser tab). */
export function subscribeDisplayMode(listener: () => void, win: Window = window): () => void {
  try {
    const query = win.matchMedia(STANDALONE);
    query.addEventListener?.('change', listener);
    return () => query.removeEventListener?.('change', listener);
  } catch {
    return () => {};
  }
}
