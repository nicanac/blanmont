/**
 * Pure helpers for the public site's smooth scrolling (Lenis), kept free of React and Lenis
 * so the rules (where it runs, which links it eases, when it steps aside) are unit-testable.
 */

/** Lenis runs on the public site only; the back office keeps native scrolling. */
export function isSmoothScrollRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return !(pathname === '/admin' || pathname.startsWith('/admin/'));
}

/**
 * The in-page element a click on `anchor` should ease to, or null when the browser should
 * handle the click itself: another page, a new tab, a download, a modifier key, an empty
 * or missing fragment.
 */
export function inPageAnchorTarget(
  anchor: HTMLAnchorElement,
  event: Pick<MouseEvent, 'button' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'defaultPrevented'>,
  doc: Document = document
): HTMLElement | null {
  if (event.defaultPrevented || event.button !== 0) return null;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  if (anchor.hasAttribute('download')) return null;
  const targetAttr = anchor.getAttribute('target');
  if (targetAttr && targetAttr !== '_self') return null;

  const raw = anchor.getAttribute('href');
  if (!raw || !raw.includes('#')) return null;

  let url: URL;
  try {
    url = new URL(anchor.href, doc.baseURI);
  } catch {
    return null;
  }
  const here = doc.location;
  if (url.origin !== here.origin || url.pathname !== here.pathname || url.search !== here.search) return null;

  const id = url.hash.slice(1);
  if (!id) return null;
  let decoded = id;
  try {
    decoded = decodeURIComponent(id);
  } catch {
    // keep the raw id
  }
  return doc.getElementById(decoded);
}

/**
 * True while a drawer or dialog has locked the page (`overflow: hidden` on <html> or <body>):
 * Lenis must then leave the wheel alone so the page under the overlay does not move.
 */
export function isPageScrollLocked(doc: Document = document): boolean {
  const html = doc.documentElement;
  const body = doc.body;
  return html.style.overflow === 'hidden' || body?.style.overflow === 'hidden';
}

const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);

/**
 * True when a key press will scroll the page itself (arrows, Page Up/Down, Home, End, Space
 * outside a field or button). Lenis must drop its easing tail first, or its next frame cuts the
 * browser's own keyboard scroll short.
 */
export function isPageScrollKey(event: Pick<KeyboardEvent, 'key' | 'target' | 'defaultPrevented'>): boolean {
  if (event.defaultPrevented || !SCROLL_KEYS.has(event.key)) return false;
  const target = event.target;
  if (!(target instanceof Element)) return true;
  if (target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return false;
  if (event.key === ' ' && target.closest('button, a[href], summary, [role="button"]')) return false;
  return true;
}

/**
 * Hands keyboard focus to the anchor target once the scroll has landed (skip link, « Aller au
 * formulaire »…), without a second scroll. A non-focusable target gets tabindex="-1" first.
 */
export function focusAnchorTarget(target: HTMLElement): void {
  if (target.tabIndex < 0 && !target.hasAttribute('tabindex')) {
    target.setAttribute('tabindex', '-1');
  }
  target.focus({ preventScroll: true });
}
