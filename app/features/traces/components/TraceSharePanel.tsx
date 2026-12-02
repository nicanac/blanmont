'use client';

import { useEffect, useId, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { toast } from 'sonner';
import {
  ClipboardDocumentIcon,
  QrCodeIcon,
  ShareIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { Button } from '@/app/components/ui/Button';
import { formatKm, formatMeters } from '@/app/utils/format';
import { SITE_URL } from '@/app/constants/site';

export interface TraceSharePanelProps {
  traceId: string;
  name: string;
  hasGpx: boolean;
  distanceKm?: number | null;
  elevationM?: number | null;
}

/**
 * Native `<dialog>` share panel providing one-click link copy, WhatsApp share,
 * and a live QR code (for GPX mobile download when available, else route sheet URL).
 */
export default function TraceSharePanel({
  traceId,
  name,
  hasGpx,
  distanceKm,
  elevationM,
}: TraceSharePanelProps): React.ReactElement {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [qrMode, setQrMode] = useState<'gpx' | 'page'>(hasGpx ? 'gpx' : 'page');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [origin, setOrigin] = useState(SITE_URL);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate client origin for share/QR links
      setOrigin(window.location.origin);
    }
  }, []);

  const pageUrl = `${origin}/traces/${traceId}`;
  const gpxDownloadUrl = `${origin}/api/traces/${traceId}/gpx`;
  const activeQrUrl = qrMode === 'gpx' && hasGpx ? gpxDownloadUrl : pageUrl;

  useEffect(() => {
    if (!open) return;
    let active = true;
    QRCode.toDataURL(activeQrUrl, { width: 200, margin: 1 })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [open, activeQrUrl]);

  const openModal = (): void => {
    setOpen(true);
    dialogRef.current?.showModal();
  };

  const closeModal = (): void => {
    dialogRef.current?.close();
    setOpen(false);
  };

  const copyUrl = async (url: string, label: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success(label);
    } catch {
      toast.error('Impossible de copier le lien.');
    }
  };

  const facts = [
    formatKm(distanceKm) && `${formatKm(distanceKm)} km`,
    formatMeters(elevationM) && `${formatMeters(elevationM)} m D+`,
  ]
    .filter(Boolean)
    .join(' · ');
  const whatsappText = encodeURIComponent(
    `${name}${facts ? ` (${facts})` : ''} — ${pageUrl}`
  );

  return (
    <>
      <Button type="button" variant="outline" onClick={openModal} aria-haspopup="dialog">
        <QrCodeIcon className="size-4" aria-hidden="true" />
        Partager
      </Button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === dialogRef.current) closeModal();
        }}
        className="m-auto w-full max-w-md rounded-md border border-line bg-paper p-0 text-ink shadow-xl backdrop:bg-ink/50 dark:border-night-line dark:bg-night-2 dark:text-snow"
      >
        <div className="space-y-5 p-6">
          <div className="flex items-start justify-between gap-4 border-b border-line pb-3 dark:border-night-line">
            <div>
              <p className="font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
                Partager au peloton
              </p>
              <h2 id={titleId} className="mt-0.5 font-semiwide text-lg font-extrabold text-ink dark:text-snow">
                {name}
              </h2>
            </div>
            <button
              type="button"
              onClick={closeModal}
              aria-label="Fermer la fenêtre de partage"
              className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md text-ink-3 hover:bg-paper-2 hover:text-ink dark:text-snow-3 dark:hover:bg-night-3 dark:hover:text-snow"
            >
              <XMarkIcon className="size-5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-col items-center gap-3 rounded-md border border-line bg-white p-4 dark:border-night-line dark:bg-night-3">
            {hasGpx && (
              <div className="inline-flex rounded-md border border-line bg-paper-2 p-0.5 dark:border-night-line dark:bg-night-2">
                <button
                  type="button"
                  onClick={() => setQrMode('gpx')}
                  aria-pressed={qrMode === 'gpx'}
                  className={`min-h-8 rounded-sm px-3 font-narrow text-xs font-bold uppercase tracking-[0.06em] ${
                    qrMode === 'gpx'
                      ? 'bg-ink text-paper dark:bg-snow dark:text-night'
                      : 'text-ink-2 dark:text-snow-2'
                  }`}
                >
                  QR Fichier GPX
                </button>
                <button
                  type="button"
                  onClick={() => setQrMode('page')}
                  aria-pressed={qrMode === 'page'}
                  className={`min-h-8 rounded-sm px-3 font-narrow text-xs font-bold uppercase tracking-[0.06em] ${
                    qrMode === 'page'
                      ? 'bg-ink text-paper dark:bg-snow dark:text-night'
                      : 'text-ink-2 dark:text-snow-2'
                  }`}
                >
                  QR Fiche web
                </button>
              </div>
            )}

            {qrDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qrDataUrl}
                alt={
                  qrMode === 'gpx' && hasGpx
                    ? `QR code de téléchargement GPX pour ${name}`
                    : `QR code de la fiche ${name}`
                }
                width={180}
                height={180}
                className="rounded-sm border border-line bg-white p-1.5 dark:border-night-line"
              />
            ) : (
              <div className="flex h-[180px] w-[180px] items-center justify-center rounded-sm bg-paper-2 text-xs text-ink-3 dark:bg-night-2 dark:text-snow-3">
                Génération du QR…
              </div>
            )}

            <p className="text-center text-xs text-ink-3 dark:text-snow-3">
              {qrMode === 'gpx' && hasGpx
                ? 'Scannez pour charger directement le GPX sur téléphone ou compteur.'
                : 'Scannez pour ouvrir la fiche complète sur téléphone.'}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => copyUrl(pageUrl, 'Lien de la fiche copié.')}
            >
              <ClipboardDocumentIcon className="size-4" aria-hidden="true" />
              Copier le lien
            </Button>

            <a
              href={`https://wa.me/?text=${whatsappText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-line bg-white px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-paper-2 dark:border-night-line dark:bg-night-3 dark:text-snow dark:hover:bg-night"
            >
              <ShareIcon className="size-4" aria-hidden="true" />
              WhatsApp
              <span className="sr-only"> (nouvel onglet)</span>
            </a>
          </div>
        </div>
      </dialog>
    </>
  );
}
