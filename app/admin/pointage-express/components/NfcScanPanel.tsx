'use client';

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { SignalIcon, StopIcon } from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import { buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import { tagFromNdefRecords, type PointageTagRef } from '@/app/lib/pointage-tag';
import { isWebNfcSupported, nfcErrorMessage, startNfcScan } from '@/app/lib/web-nfc';
import OpenInChromeLink from '@/app/profile/pass/OpenInChromeLink';

interface NfcScanPanelProps {
  /** A tag was tapped: its pointage link, or `null` when the tag holds something else. */
  onTag: (tag: PointageTagRef | null) => void;
  /** No ride to tick (nothing selected). */
  disabled?: boolean;
}

const noopSubscribe = (): (() => void) => () => {};

/**
 * Continuous NFC scan for the captain: each member tag tapped on the back of the phone ticks the
 * member present (the parent decides what a tap does). Chrome on Android only: elsewhere the panel
 * says what to do instead, because a tag still opens the pointage by itself on an iPhone.
 */
export default function NfcScanPanel({ onTag, disabled = false }: NfcScanPanelProps): React.ReactElement {
  // Server and first client render agree (false); the browser's answer comes right after hydration.
  const supported = useSyncExternalStore(noopSubscribe, isWebNfcSupported, () => false);
  const [status, setStatus] = useState<'idle' | 'starting' | 'scanning'>('idle');
  const abortRef = useRef<AbortController | null>(null);

  // The reading callback outlives the render that started the scan: always call the latest handler.
  const onTagRef = useRef(onTag);
  useEffect(() => {
    onTagRef.current = onTag;
  });

  const stop = useCallback((): void => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStatus('idle');
  }, []);

  // Leaving the page ends the scan.
  useEffect(() => () => abortRef.current?.abort(), []);

  const start = async (): Promise<void> => {
    const controller = new AbortController();
    abortRef.current = controller;
    setStatus('starting');
    try {
      await startNfcScan(
        {
          onReading: (records) => onTagRef.current(tagFromNdefRecords(records)),
          onUnreadable: () => toast.error(nfcErrorMessage(new DOMException('', 'NotReadableError'))),
        },
        controller.signal
      );
      if (!controller.signal.aborted) setStatus('scanning');
    } catch (error) {
      if (controller.signal.aborted) return;
      abortRef.current = null;
      setStatus('idle');
      toast.error(nfcErrorMessage(error));
    }
  };

  if (!supported) {
    return (
      <div className="border-t border-line pt-3 dark:border-night-line">
        <p className="text-xs text-ink-3 dark:text-snow-3">
          <span className="font-bold text-ink-2 dark:text-snow-2">Scan NFC indisponible ici.</span> Il demande Chrome sur un
          téléphone Android (pas Samsung Internet). Utilisez le QR code du pass, ou approchez le téléphone d’un tag : sur un
          iPhone XS ou plus récent comme sur Android, le pointage s’ouvre tout seul.
        </p>
        <OpenInChromeLink className="mt-2 inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-ink underline underline-offset-4 hover:text-brand dark:text-snow" />
      </div>
    );
  }

  const active = status === 'scanning';

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-line pt-3 dark:border-night-line">
      <p className="text-xs text-ink-2 dark:text-snow-2" aria-live="polite">
        {active ? (
          <>
            <span
              className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-vert align-middle motion-safe:animate-pulse"
              aria-hidden="true"
            />
            <span className="font-bold">Scan NFC actif.</span> Approchez un tag du dos du téléphone : un coureur par tag.
          </>
        ) : status === 'starting' ? (
          'Démarrage du scan NFC…'
        ) : (
          'Pointer les coureurs en approchant leur tag NFC.'
        )}
      </p>
      {active || status === 'starting' ? (
        <button
          type="button"
          onClick={stop}
          className={cn(buttonVariants({ variant: 'admin-secondary', size: 'sm' }), 'shrink-0')}
        >
          <StopIcon className="h-4 w-4" aria-hidden="true" />
          Arrêter le scan
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void start()}
          disabled={disabled}
          className={cn(buttonVariants({ variant: 'admin-secondary', size: 'sm' }), 'shrink-0 disabled:opacity-60')}
        >
          <SignalIcon className="h-4 w-4 text-hydro dark:text-hydro-soft" aria-hidden="true" />
          Scanner les tags NFC
        </button>
      )}
    </div>
  );
}
