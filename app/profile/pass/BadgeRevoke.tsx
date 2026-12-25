'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import { revokeBadgeAction as serverRevokeBadgeAction } from '@/app/actions/badge';
import { viaPractice } from '@/app/lib/brevet/gate';

// The practice of « Le Brevet » answers these itself (docs/brevet.md).
const revokeBadgeAction = viaPractice('revokeBadgeAction', () => serverRevokeBadgeAction);

/**
 * « Badge perdu ? » on the pass: every tag written so far stops working, and the pass gets a new
 * signature to write on a fresh tag. Two taps (ask, then confirm), because it cannot be undone.
 */
export default function BadgeRevoke({ onRevoked }: { onRevoked: () => void }): React.ReactElement {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const revoke = async (): Promise<void> => {
    setBusy(true);
    try {
      const result = await revokeBadgeAction();
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success('Anciens badges désactivés. Écrivez une nouvelle étiquette.');
      onRevoked();
    } catch {
      toast.error('Révocation impossible. Réessayez dans un instant.');
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  return confirming ? (
    <div className="space-y-2 rounded-md border border-line p-3 dark:border-night-line" role="alert">
      <p className="text-xs text-ink-2 dark:text-snow-2 leading-relaxed">
        Tous vos badges actuels cesseront de fonctionner, le QR code du pass aussi (un nouveau est généré). Continuer ?
      </p>
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={() => void revoke()} className="min-h-[44px] flex-1 rounded-md bg-brand px-3 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-60">
          {busy ? 'Révocation…' : 'Oui, révoquer'}
        </button>
        <button type="button" disabled={busy} onClick={() => setConfirming(false)} className="min-h-[44px] flex-1 rounded-md border border-line px-3 text-xs font-semibold text-ink hover:bg-paper dark:border-night-line dark:text-snow dark:hover:bg-night-3">
          Annuler
        </button>
      </div>
    </div>
  ) : (
    <button type="button" onClick={() => setConfirming(true)} className="min-h-[44px] w-full text-xs font-semibold text-ink-3 underline underline-offset-4 hover:text-ink dark:text-snow-3 dark:hover:text-snow">
      Badge perdu ? Révoquer mes badges
    </button>
  );
}
