import React from 'react';
import { CheckCircleIcon } from '@heroicons/react/24/outline';
import { ProgressTick } from '@/app/components/carte/ProgressTick';
import type { ProfileCompleteness, ProfileField } from '@/app/lib/profile-completeness';

/**
 * « Profil complété n/6 » on /profile: a graduated bar (one tick per field) and the fields still
 * missing, each a link that takes the member to that field (`onFix` opens the form or the photo
 * picker). Once all six are there it says so in one line.
 */
export function ProfileCompletenessCard({
  completeness,
  onFix,
}: {
  completeness: ProfileCompleteness;
  onFix: (field: ProfileField) => void;
}): React.ReactElement {
  const { done, total, missing, items } = completeness;
  const complete = missing.length === 0;
  return (
    <section
      aria-labelledby="profile-completeness-title"
      className="rounded-md border border-line bg-white p-6 dark:border-night-line dark:bg-night-2 space-y-3"
    >
      <p className="flex items-baseline justify-between gap-3">
        <span
          id="profile-completeness-title"
          className="font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3"
        >
          Profil complété
        </span>
        <span className="font-narrow text-lg font-extrabold tabular-nums text-ink dark:text-snow">
          {done}/{total}
        </span>
      </p>
      <ProgressTick
        value={done}
        max={total}
        label="Profil complété"
        valueText={`${done} champ${done > 1 ? 's' : ''} sur ${total}`}
        ink={complete ? 'vert' : 'ambre'}
      />
      {complete ? (
        <p className="flex items-center gap-1.5 text-xs text-vert-strong dark:text-vert-vif">
          <CheckCircleIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
          Tout est renseigné : {items.map((item) => item.label.toLowerCase()).join(', ')}.
        </p>
      ) : (
        <div className="space-y-1.5">
          <p className="text-xs text-ink-3 dark:text-snow-3">À compléter :</p>
          <ul className="space-y-1">
            {missing.map((item) => (
              <li key={item.field}>
                <a
                  href={`#profile-field-${item.field}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onFix(item.field);
                  }}
                  className="inline-flex min-h-[44px] items-center text-xs font-semibold text-brand underline hover:text-brand-strong dark:text-brand-soft"
                >
                  {item.label} &rarr;
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
