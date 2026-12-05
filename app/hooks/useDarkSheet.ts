'use client';

import { useSyncExternalStore } from 'react';

/**
 * True while the night sheet is on (`.dark` on <html>, set by ThemeContext).
 * Surfaces that read inks at render time (Leaflet paths, canvas) call it so they repaint
 * when the member switches theme. It needs no provider, so a map rendered alone in a
 * test or a portal still works. On the server it reports the day sheet.
 */
function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => observer.disconnect();
}

function isDark(): boolean {
  return document.documentElement.classList.contains('dark');
}

export function useDarkSheet(): boolean {
  return useSyncExternalStore(subscribe, isDark, () => false);
}
