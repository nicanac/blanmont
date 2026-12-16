'use client';

import React, { useSyncExternalStore } from 'react';
import { ArrowTopRightOnSquareIcon } from '@heroicons/react/24/outline';
import { chromeIntentUrl, isAndroidNonChromeBrowser } from '@/app/lib/web-nfc';

const noopSubscribe = (): (() => void) => () => {};

/** This page, as an intent URL that opens it in Chrome; `null` outside an Android browser other than Chrome. */
function currentPageInChrome(): string | null {
  return isAndroidNonChromeBrowser() ? chromeIntentUrl(window.location.href) : null;
}

/**
 * « Ouvrir dans Chrome », shown only in an Android browser other than Chrome (Samsung Internet…):
 * there Web NFC is missing or never reaches the tag (#618), while Chrome on the same phone writes it.
 * Renders nothing elsewhere, and nothing on the server.
 */
export default function OpenInChromeLink({ className }: { className: string }): React.ReactElement | null {
  const href = useSyncExternalStore(noopSubscribe, currentPageInChrome, () => null);
  if (!href) return null;
  return (
    <a href={href} className={className}>
      <ArrowTopRightOnSquareIcon className="h-4 w-4 text-brand" aria-hidden="true" />
      <span>Ouvrir cette page dans Chrome</span>
    </a>
  );
}
