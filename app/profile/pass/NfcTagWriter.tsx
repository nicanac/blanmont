'use client';

import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { CheckIcon, ClipboardDocumentIcon, SignalIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import { NTAG213_CAPACITY, ndefUrlRecordSize } from '@/app/lib/pointage-tag';
import { isWebNfcSupported, nfcErrorMessage, verifyNfcUrl, writeNfcUrl } from '@/app/lib/web-nfc';
import OpenInChromeLink from './OpenInChromeLink';

interface NfcTagWriterProps {
  /** The member's signed pointage link (same as the QR code), or `null` when it cannot be signed. */
  url: string | null;
  /** Runs once the tag is written (the caller records that the badge was issued). Never undoes the write when it throws. */
  onWritten?: () => Promise<void> | void;
  /** Button label; defaults to the member's own wording. */
  buttonLabel?: string;
  /** Sentence under the title; defaults to the member's own wording. */
  intro?: string;
}

const noopSubscribe = (): (() => void) => () => {};

/** How long « Lien copié » / « Copie impossible » stays shown. */
const COPY_FEEDBACK_MS = 2500;

/**
 * Copies the tag link, so a member can write it with a native NFC app (NFC Tools…) where Web NFC is
 * missing (iPhone, a browser other than Chrome). The status line is the visible feedback and the live
 * region at once; the button is never disabled, so a failed copy can be retried.
 */
function CopyLinkButton({ url }: { url: string }): React.ReactElement {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const copy = async (): Promise<void> => {
    let ok = true;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // No clipboard (not HTTPS) or permission denied.
      ok = false;
    }
    if (timerRef.current) clearTimeout(timerRef.current);
    setCopyState(ok ? 'copied' : 'failed');
    timerRef.current = setTimeout(() => setCopyState('idle'), COPY_FEEDBACK_MS);
  };

  const Icon = copyState === 'copied' ? CheckIcon : ClipboardDocumentIcon;

  return (
    <div className="space-y-1">
      <button type="button" onClick={() => void copy()} className={buttonClass}>
        <Icon className={copyState === 'copied' ? 'h-4 w-4 text-vert' : 'h-4 w-4 text-brand'} aria-hidden="true" />
        <span>Copier le lien de l’étiquette</span>
      </button>
      <p role="status" className="min-h-4 text-xs text-ink-3 dark:text-snow-3">
        {copyState === 'copied'
          ? 'Lien copié. Dans votre appli NFC, ajoutez un enregistrement « URL » et collez-le.'
          : copyState === 'failed'
            ? 'Copie impossible sur ce navigateur. Utilisez le bouton d’écriture, ou demandez à un capitaine.'
            : ''}
      </p>
    </div>
  );
}

const buttonClass =
  'w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-line dark:border-night-line text-xs font-semibold text-ink dark:text-snow hover:bg-paper dark:hover:bg-night-3 transition-colors min-h-[44px] disabled:opacity-60';

/**
 * Writes the member's pointage link on a blank NFC tag (Web NFC `NDEFReader.write`). A captain then
 * ticks the member by tapping the tag. Chrome on Android, over HTTPS, after a tap on the button;
 * elsewhere the block explains why it is not offered.
 */
export default function NfcTagWriter({
  url,
  onWritten,
  buttonLabel = 'Écrire mon étiquette NFC',
  intro = 'Programmez une étiquette NFC vierge (NTAG213 ou plus) : le capitaine vous pointe en l’approchant de son téléphone. L’écriture remplace le contenu de l’étiquette.',
}: NfcTagWriterProps): React.ReactElement {
  // Server and first client render agree (false); the browser's answer comes right after hydration.
  const supported = useSyncExternalStore(noopSubscribe, isWebNfcSupported, () => false);
  const [writing, setWriting] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const cancel = (): void => {
    abortRef.current?.abort();
  };

  const write = async (): Promise<void> => {
    if (!url) return;
    if (ndefUrlRecordSize(url) > NTAG213_CAPACITY) {
      toast.error('Le lien est trop long pour une étiquette NTAG213. Utilisez une NTAG215 ou NTAG216.');
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setWriting(true);
    try {
      await writeNfcUrl(url, controller.signal);
      // The tag is still on the phone: read it back, so a bad or counterfeit tag shows now, not on Saturday.
      if (await verifyNfcUrl(url)) {
        toast.success('Étiquette écrite et relue : elle est bonne.');
      } else {
        toast.warning('Étiquette écrite, mais pas relue. Approchez-la d’un téléphone capitaine pour la tester.');
      }
      try {
        await onWritten?.();
      } catch {
        // The tag itself is fine; only the club's count of issued badges missed it.
      }
      try {
        navigator.vibrate?.(60);
      } catch {
        // no haptics: ignore
      }
    } catch (error) {
      // A cancel by the member is not an error.
      if (!controller.signal.aborted) toast.error(nfcErrorMessage(error));
    } finally {
      abortRef.current = null;
      setWriting(false);
    }
  };

  return (
    <div className="rounded-md bg-paper dark:bg-night border border-line dark:border-night-line p-3 space-y-2.5">
      <div className="flex items-center gap-2">
        <SignalIcon className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
        <h3 className="text-xs font-bold uppercase tracking-wider text-ink dark:text-snow">Étiquette NFC</h3>
      </div>

      {!url ? (
        <p className="text-xs text-ink-3 dark:text-snow-3 leading-relaxed">
          Étiquette indisponible pour le moment : la signature de votre pass n’a pas pu être récupérée. Rechargez la page
          avec du réseau, ou utilisez le QR code.
        </p>
      ) : !supported ? (
        <>
          <p className="text-xs text-ink-3 dark:text-snow-3 leading-relaxed">
            L’écriture depuis le site demande Chrome sur un téléphone Android : les autres navigateurs (Samsung Internet
            compris) n’atteignent pas l’étiquette. Sur Android, ouvrez cette page dans Chrome. Sinon, copiez le lien et
            écrivez-le avec une appli NFC (NFC Tools par exemple) : ajoutez un enregistrement « URL », collez le lien, puis
            écrivez l’étiquette. Une étiquette programmée se lit sans rien installer, sur Android comme sur iPhone XS et plus
            récent.
          </p>
          <OpenInChromeLink className={buttonClass} />
          <CopyLinkButton url={url} />
        </>
      ) : (
        <>
          <p className="text-xs text-ink-3 dark:text-snow-3 leading-relaxed">
            {intro}
          </p>
          {writing ? (
            <>
              <p className="text-xs font-semibold text-ink dark:text-snow" role="status">
                Approchez l’étiquette du dos du téléphone et ne bougez plus.
              </p>
              <button type="button" onClick={cancel} className={buttonClass}>
                <XMarkIcon className="h-4 w-4 text-brand" aria-hidden="true" />
                <span>Annuler</span>
              </button>
            </>
          ) : (
            <button type="button" onClick={() => void write()} className={buttonClass}>
              <SignalIcon className="h-4 w-4 text-brand" aria-hidden="true" />
              <span>{buttonLabel}</span>
            </button>
          )}
          <p className="text-xs text-ink-3 dark:text-snow-3 leading-relaxed">
            L’écriture ne passe pas ? Copiez le lien et écrivez-le avec une appli NFC (NFC Tools par exemple), en
            enregistrement « URL ».
          </p>
          <CopyLinkButton url={url} />
        </>
      )}
    </div>
  );
}
