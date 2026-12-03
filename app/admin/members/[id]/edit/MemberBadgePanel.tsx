'use client';

import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { getBadgeInfoAction, markBadgeIssuedAction, revokeBadgeAction, type BadgeInfo } from '@/app/actions/badge';
import NfcTagWriter from '@/app/profile/pass/NfcTagWriter';
import { buildPointageTagUrl } from '@/app/lib/pointage-tag';
import AdminSection from '../../../components/AdminSection';

/**
 * « Badge NFC » of one member (docs/nfc-badges.md): who is badged, writing a tag for them (a captain's
 * Android phone does it for members who cannot, e.g. on an iPhone) and revoking a lost badge.
 */
export default function MemberBadgePanel({ memberId }: { memberId: string }): React.ReactElement {
  const [badge, setBadge] = useState<BadgeInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  // Bumped after a write to read the badge again.
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;
    getBadgeInfoAction(memberId).then(
      (result) => {
        if (!current) return;
        if (result.success) setBadge(result.badge);
        else setError(result.error);
      },
      () => current && setError('Badge illisible. Rechargez la page.')
    );
    return () => {
      current = false;
    };
  }, [memberId, version]);

  const revoke = async (): Promise<void> => {
    setConfirming(false);
    const result = await revokeBadgeAction(memberId);
    if (result.success) {
      setBadge(result.badge);
      toast.success('Badges du membre désactivés : écrivez une nouvelle étiquette.');
    } else {
      toast.error(result.error);
    }
  };

  const url = badge?.sig ? buildPointageTagUrl(window.location.origin, badge.memberId, badge.sig) : null;
  const status = !badge ? '' : badge.issuedAt ? `Badge écrit le ${new Date(badge.issuedAt).toLocaleDateString('fr-BE')}` : 'Aucun badge écrit';

  return (
    <AdminSection title="Badge NFC" description={error ?? status}>
      {badge && (
        <div className="space-y-3">
          <NfcTagWriter
            url={url}
            buttonLabel="Écrire l’étiquette de ce membre"
            intro="Posez une étiquette NFC vierge (NTAG213 ou plus) contre le téléphone : elle pointera ce membre. L’écriture remplace le contenu de l’étiquette."
            onWritten={async () => {
              await markBadgeIssuedAction(badge.epoch, memberId);
              setVersion((v) => v + 1);
            }}
          />
          {badge.epoch > 0 && <p className="text-xs text-ink-3 dark:text-snow-3">Badges révoqués : {badge.epoch} fois.</p>}
          {confirming ? (
            <div className="flex flex-wrap items-center gap-2" role="alert">
              <span className="text-xs text-ink-2 dark:text-snow-2">Les étiquettes actuelles du membre cesseront de fonctionner.</span>
              <button type="button" onClick={() => void revoke()} className="min-h-[44px] rounded-md bg-brand px-3 text-xs font-semibold text-white hover:bg-brand-strong">
                Confirmer la révocation
              </button>
              <button type="button" onClick={() => setConfirming(false)} className="min-h-[44px] rounded-md border border-line px-3 text-xs font-semibold text-ink dark:border-night-line dark:text-snow">
                Annuler
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirming(true)} className="min-h-[44px] text-xs font-semibold text-ink-3 underline underline-offset-4 hover:text-ink dark:text-snow-3 dark:hover:text-snow">
              Badge perdu ? Révoquer les badges de ce membre
            </button>
          )}
        </div>
      )}
    </AdminSection>
  );
}
