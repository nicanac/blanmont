'use client';

import React, { useSyncExternalStore } from 'react';
import { DevicePhoneMobileIcon } from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import { canInstallApp, promptInstall, subscribeInstallPrompt } from '@/app/lib/pwa/install-prompt';

/** True when the browser can install the app now. Always false on the server and with the PWA off. */
export function useCanInstallApp(): boolean {
  return useSyncExternalStore(subscribeInstallPrompt, canInstallApp, () => false);
}

interface Props {
  /** `footer`: a link-styled entry of the footer's bottom row, with its leading « · ». `pass`: a button. */
  variant: 'footer' | 'pass';
}

/**
 * « Installer l'app » (docs/pwa.md). Renders nothing unless the browser has said it can install
 * the app, so with the PWA flag off, on iOS, on Firefox and once installed, the page is unchanged.
 */
export default function InstallAppButton({ variant }: Props): React.JSX.Element | null {
  const canInstall = useCanInstallApp();
  if (!canInstall) return null;

  const onClick = async (): Promise<void> => {
    // promptInstall() is the first await: the browser dialog needs this click's user activation.
    const outcome = await promptInstall();
    if (outcome === 'accepted') toast.success('L’app Blanmont est installée sur cet appareil.');
    else if (outcome === 'unavailable') toast.error('Installation impossible depuis ce navigateur.');
  };

  if (variant === 'footer') {
    return (
      <>
        <span className="text-xs text-line dark:text-night-line" aria-hidden="true">
          ·
        </span>
        <button
          type="button"
          onClick={onClick}
          className="cursor-pointer text-left text-xs text-ink-3 underline-offset-4 hover:text-brand hover:underline dark:text-snow-3 dark:hover:text-brand-soft"
        >
          Installer l’app
        </button>
      </>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-3 flex w-fit min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-line px-3 py-2 text-xs font-semibold text-ink transition-colors hover:bg-paper-2 dark:border-night-line dark:text-snow dark:hover:bg-night-3"
    >
      <DevicePhoneMobileIcon className="h-4 w-4 text-brand" aria-hidden="true" />
      <span>Installer l’app sur ce téléphone</span>
    </button>
  );
}
