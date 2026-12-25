import React from 'react';
import { ArrowDownTrayIcon, ArrowsPointingOutIcon } from '@heroicons/react/24/outline';
import { BoltIcon } from '@heroicons/react/24/solid';
import InstallAppButton from '@/app/components/pwa/InstallAppButton';
import { getBadgeInfoAction as serverGetBadgeInfoAction, markBadgeIssuedAction as serverMarkBadgeIssuedAction } from '@/app/actions/badge';
import { isPractising, viaPractice } from '@/app/lib/brevet/gate';
import NfcTagWriter from './NfcTagWriter';
import BadgeRevoke from './BadgeRevoke';

// The practice of « Le Brevet » answers these itself (docs/brevet.md).
const getBadgeInfoAction = viaPractice('getBadgeInfoAction', () => serverGetBadgeInfoAction);
const markBadgeIssuedAction = viaPractice('markBadgeIssuedAction', () => serverMarkBadgeIssuedAction);

export type QrMode = 'pointage' | 'ice';

/** Pointage express panel: QR mode tabs, the QR code, full screen / download, NFC badge, offline hint. */
export default function QrPanel({
  qrMode,
  setQrMode,
  qrSvg,
  pointageUrl,
  pointageSig,
  onFullscreen,
  onDownload,
}: {
  qrMode: QrMode;
  setQrMode: (mode: QrMode) => void;
  qrSvg: string;
  pointageUrl: string | null;
  pointageSig?: string;
  onFullscreen: () => void;
  onDownload: () => void;
}): React.ReactElement {
  return (
    <div className="rounded-lg border border-line dark:border-night-line bg-white dark:bg-night-2 p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center justify-center h-7 w-7 rounded-md bg-brand/10 text-brand">
            <BoltIcon className="h-4 w-4" />
          </span>
          <h3 className="text-base font-bold text-ink dark:text-snow">
            Pointage express au départ
          </h3>
        </div>

        <span className="text-xs font-narrow tabular-nums font-semibold text-ink-3 dark:text-snow-3 uppercase">
          Lecture rapide
        </span>
      </div>

      <p className="text-xs text-ink-3 dark:text-snow-3 leading-relaxed">
        Présentez ce QR code aux capitaines de route ou organisateurs à Blanmont le samedi /
        dimanche pour enregistrer instantanément votre présence au peloton.
      </p>

      {/* QR Mode Selector Tabs */}
      <div className="grid grid-cols-2 gap-1 rounded-md bg-paper dark:bg-night p-1 border border-line dark:border-night-line">
        <button
          type="button"
          aria-pressed={qrMode === 'pointage'}
          onClick={() => setQrMode('pointage')}
          className={`px-3 py-2 text-xs font-semibold uppercase tracking-wider rounded transition-colors min-h-[40px] ${
            qrMode === 'pointage'
              ? 'bg-white dark:bg-night-2 text-brand-strong dark:text-brand-soft shadow-2xs font-bold'
              : 'text-ink-3 dark:text-snow-3 hover:text-ink dark:hover:text-snow'
          }`}
        >
          Pointage au départ
        </button>
        <button
          type="button"
          aria-pressed={qrMode === 'ice'}
          onClick={() => setQrMode('ice')}
          className={`px-3 py-2 text-xs font-semibold uppercase tracking-wider rounded transition-colors min-h-[40px] ${
            qrMode === 'ice'
              ? 'bg-white dark:bg-night-2 text-brand-strong dark:text-brand-soft shadow-2xs font-bold'
              : 'text-ink-3 dark:text-snow-3 hover:text-ink dark:hover:text-snow'
          }`}
        >
          Fiche de secours ICE
        </button>
      </div>

      {/* The QR Code Container */}
      <div className="relative flex flex-col items-center justify-center p-6 rounded-lg bg-white border border-line text-center">
        {qrSvg ? (
          <div
            className="w-52 h-52 sm:w-60 sm:h-60 flex items-center justify-center cursor-pointer select-none transition-transform hover:scale-[1.02]"
            onClick={onFullscreen}
            title="Cliquer pour afficher en plein écran au départ"
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
        ) : (
          <div className="w-52 h-52 flex items-center justify-center text-xs text-ink-3">
            Génération du QR code…
          </div>
        )}

        <div className="mt-3 text-center">
          <span className="text-xs font-narrow tabular-nums font-bold text-ink tracking-wider uppercase">
            {qrMode === 'pointage'
              ? 'Pointage de la sortie du club'
              : 'Carte de secours vCard numérique'}
          </span>
          <p className="text-xs text-ink-3 mt-0.5">
            {qrMode === 'pointage'
              ? 'Scannable avec tout smartphone ou lecteur club'
              : 'Compose automatiquement le contact ICE'}
          </p>
        </div>
      </div>

      {/* QR Actions: Fullscreen & Download */}
      <div className="grid grid-cols-2 gap-2.5 pt-1">
        <button
          type="button"
          onClick={onFullscreen}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-line dark:border-night-line text-xs font-semibold text-ink dark:text-snow hover:bg-paper dark:hover:bg-night-3 transition-colors min-h-[44px]"
        >
          <ArrowsPointingOutIcon className="h-4 w-4 text-brand" />
          <span>Plein écran</span>
        </button>

        <button
          type="button"
          onClick={onDownload}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-line dark:border-night-line text-xs font-semibold text-ink dark:text-snow hover:bg-paper dark:hover:bg-night-3 transition-colors min-h-[44px]"
        >
          <ArrowDownTrayIcon className="h-4 w-4 text-brand" />
          <span>Télécharger</span>
        </button>
      </div>

      {/* NFC tag carrying the same pointage link (Chrome Android writes it, any phone reads it). Not in the
          practice: it would write an invented link on the member's real badge. */}
      {qrMode === 'pointage' && !isPractising() && (
        <>
          <NfcTagWriter
            url={pointageUrl}
            onWritten={async () => {
              // Count the badge as issued only if the tag carries the signature the server holds now.
              const info = await getBadgeInfoAction();
              if (info.success && info.badge.sig === pointageSig) await markBadgeIssuedAction(info.badge.epoch);
            }}
          />
          {pointageUrl && <BadgeRevoke onRevoked={() => window.location.reload()} />}
        </>
      )}

      {/* Offline usage hint */}
      <div className="rounded-md bg-paper dark:bg-night border border-line dark:border-night-line p-3 text-xs text-ink-3 dark:text-snow-3 leading-relaxed">
        <strong>Conseil :</strong> Ajoutez cette page à l&apos;écran d&apos;accueil de
        votre téléphone (PWA). Le pass et le QR code restent disponibles même sans réseau
        4G/5G en pleine campagne brabançonne.
        {/* Only where the browser can install the app (PWA flag on, Chromium). */}
        <InstallAppButton variant="pass" />
      </div>
    </div>
  );
}
