import React from 'react';
import { ProgressTick } from '@/app/components/carte/ProgressTick';
import { formatDate } from '@/app/components/payments/format';
import { campaignCountdown, countdownLabel } from '@/app/lib/shop/size-run';

/**
 * The group order's countdown as a graduated scale strip: opened on the left, closes on the
 * right, filled in route red up to today. One graduation per day when the order runs 20 days
 * or less. The reading ("Encore 5 jours…") is printed, the strip only reinforces it.
 */
export function CampaignCountdown({
  opensAt,
  closesAt,
  now,
}: {
  opensAt?: string;
  closesAt: string;
  now: number;
}): React.ReactElement {
  const c = campaignCountdown(opensAt, closesAt, now);
  return (
    <div className="w-full max-w-md space-y-1.5">
      <p className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-brand-strong dark:text-brand-soft">
        {countdownLabel(c)}
      </p>
      <ProgressTick
        value={c.elapsedDays}
        max={c.totalDays}
        ink="brand"
        label="Avancement de la commande groupée"
        valueText={c.closed ? 'Clôturée' : `${c.daysLeft} jour${c.daysLeft > 1 ? 's' : ''} restant${c.daysLeft > 1 ? 's' : ''} sur ${c.totalDays}`}
      />
      <div className="flex justify-between gap-3 font-narrow text-micro font-bold uppercase tracking-[0.06em] text-ink-3 tabular-nums dark:text-snow-3">
        <span>{opensAt ? `Ouverte le ${formatDate(opensAt)}` : 'Ouverte'}</span>
        <span>{`Clôture le ${formatDate(closesAt)}`}</span>
      </div>
    </div>
  );
}
