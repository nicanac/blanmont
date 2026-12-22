import { useCallback, useEffect, useState } from 'react';

export interface FullScreen {
  full: boolean;
  enter: () => void;
  leave: () => void;
}

const leaveBrowser = (): void => {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
};

/**
 * Full screen in two layers: `full` is for the page to cover the window with its own layout, and the
 * browser is asked to put its bars away. The whole document goes full screen, not one element, so
 * lists and messages drawn at the end of the page still show. A browser that refuses (iPhone) keeps
 * the first layer. Leaving the browser's full screen (Échap) leaves both.
 */
export function useFullScreen(): FullScreen {
  const [full, setFull] = useState(false);
  const enter = useCallback((): void => {
    setFull(true);
    void document.documentElement.requestFullscreen?.()?.catch(() => {});
  }, []);
  const leave = useCallback((): void => {
    setFull(false);
    leaveBrowser();
  }, []);
  useEffect(() => {
    const sync = (): void => {
      if (!document.fullscreenElement) setFull(false);
    };
    document.addEventListener('fullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      leaveBrowser();
    };
  }, []);
  return { full, enter, leave };
}
