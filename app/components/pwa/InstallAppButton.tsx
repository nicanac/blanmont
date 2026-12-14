'use client';

import React, { useRef, useSyncExternalStore } from 'react';
import { DevicePhoneMobileIcon } from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import {
  installMode,
  promptInstall,
  subscribeInstallPrompt,
  type InstallMode,
} from '@/app/lib/pwa/install-prompt';
import { cn } from '@/app/utils/cn';
import IosInstallSheet, { type IosInstallSheetHandle } from './IosInstallSheet';

/** What the install button can do here. Always null on the server and with the PWA off. */
export function useInstallMode(): InstallMode {
  return useSyncExternalStore(subscribeInstallPrompt, installMode, () => null);
}

interface Props {
  /**
   * `nav`: icon button in the header bar (desktop and mobile), next to the theme toggle.
   * `footer`: link-styled entry of the footer's bottom row, with its leading « · ».
   * `pass`: button on the member pass tip, one-tap installs only (the tip already explains iOS).
   */
  variant: 'nav' | 'footer' | 'pass';
  /** Extra classes for the `nav` button, e.g. the breakpoint at which the desktop bar has room. */
  className?: string;
}

const LABEL = 'Installer l’app';

/**
 * « Installer l'app » (docs/pwa.md). Renders nothing when there is nothing to offer: PWA flag off,
 * app already installed or running installed, or a browser that cannot install (Firefox desktop).
 * On iPhone it opens a how-to sheet; elsewhere it opens the browser's install dialog.
 */
export default function InstallAppButton({ variant, className }: Props): React.JSX.Element | null {
  const mode = useInstallMode();
  const sheetRef = useRef<IosInstallSheetHandle>(null);
  if (mode === null || (variant === 'pass' && mode === 'ios')) return null;

  const onClick = async (): Promise<void> => {
    if (mode === 'ios') {
      sheetRef.current?.open();
      return;
    }
    // promptInstall() is the first await: the browser dialog needs this click's user activation.
    const outcome = await promptInstall();
    if (outcome === 'accepted') toast.success('L’app Blanmont est installée sur cet appareil.');
    else if (outcome === 'unavailable') toast.error('Installation impossible depuis ce navigateur.');
  };

  const sheet = mode === 'ios' ? <IosInstallSheet ref={sheetRef} /> : null;

  if (variant === 'nav') {
    return (
      <>
        <button
          type="button"
          onClick={onClick}
          title={LABEL}
          aria-label={LABEL}
          className={cn(
            'group inline-flex size-10 min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-md border border-line bg-white text-ink transition-colors duration-200 hover:border-ink hover:bg-ink active:translate-y-px sm:min-h-[40px] sm:min-w-[40px] dark:border-night-line dark:bg-night-2 dark:text-snow dark:hover:border-snow dark:hover:bg-snow',
            className,
          )}
        >
          <DevicePhoneMobileIcon className="h-[18px] w-[18px] text-brand transition-colors duration-200 group-hover:text-white dark:text-brand-soft dark:group-hover:text-brand" aria-hidden="true" />
        </button>
        {sheet}
      </>
    );
  }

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
          {LABEL}
        </button>
        {sheet}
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
