'use client';

import React from 'react';
import { XMarkIcon } from '@heroicons/react/24/outline';
import type { QrMode } from './QrPanel';

/** Full-screen QR code for scanning at the departure. */
export default function FullscreenQr({
  qrMode,
  qrSvg,
  memberName,
  onClose,
}: {
  qrMode: QrMode;
  qrSvg: string;
  memberName: string;
  onClose: () => void;
}): React.ReactElement {
  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 animate-in fade-in duration-200 motion-reduce:animate-none"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-lg p-6 sm:p-8 max-w-sm w-full text-center space-y-4 shadow-2xl relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer le plein écran"
          className="absolute top-3 right-3 p-2 rounded-md text-ink-3 hover:text-ink hover:bg-paper transition-colors min-h-[44px] min-w-[44px] inline-flex items-center justify-center"
        >
          <XMarkIcon className="h-6 w-6" />
        </button>

        <div>
          <span className="text-xs font-bold uppercase tracking-[0.1em] text-brand">
            CC Saint-Martin Blanmont
          </span>
          <h2 className="text-lg font-bold text-ink mt-0.5">
            {qrMode === 'pointage' ? 'Pointage express au départ' : 'Fiche d’urgence ICE'}
          </h2>
          <p className="text-xs text-ink-3 mt-1">{memberName}</p>
        </div>

        <div className="p-4 bg-white rounded-md border border-line flex items-center justify-center">
          <div
            className="w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center"
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
        </div>

        <p className="text-xs text-ink-3">
          Luminosité maximale recommandée pour le scan en extérieur.
        </p>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 bg-ink text-white text-xs font-bold uppercase tracking-wider rounded-md hover:bg-night-line transition-colors min-h-[44px]"
        >
          Fermer
        </button>
      </div>
    </div>
  );
}
