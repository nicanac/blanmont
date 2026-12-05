import React from 'react';
import { cn } from '@/app/utils/cn';
import {
  PASSWORD_STRENGTH_LABEL,
  passwordStrength,
  passwordStrengthHint,
} from '@/app/lib/password-strength';

/** Spot ink of the filled segments per level (faible red, moyen amber, bon blue, fort green). */
const LEVEL_FILL = {
  1: 'bg-brand',
  2: 'bg-ambre',
  3: 'bg-hydro',
  4: 'bg-vert',
} as const;

/**
 * Four hairline segments under the new-password field, filled up to the strength level, with the
 * level read out (« Robustesse : moyen ») in a polite live region so a screen reader hears it
 * change. Renders the empty track while the field is empty.
 */
export function PasswordStrengthMeter({
  password,
  id,
  className,
}: {
  password: string;
  /** Id of the text, for the input's `aria-describedby`. */
  id: string;
  className?: string;
}): React.ReactElement {
  const level = passwordStrength(password);
  const hint = passwordStrengthHint(password, level);
  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="grid grid-cols-4 gap-1" aria-hidden="true" data-testid="password-strength-segments">
        {[1, 2, 3, 4].map((segment) => (
          <span
            key={segment}
            data-filled={level >= segment ? 'true' : 'false'}
            className={cn(
              'h-1 rounded-sm transition-colors',
              level >= segment && level > 0 ? LEVEL_FILL[level as 1 | 2 | 3 | 4] : 'bg-line dark:bg-night-line'
            )}
          />
        ))}
      </div>
      <p id={id} aria-live="polite" className="min-h-4 text-xs text-ink-3 dark:text-snow-3">
        {level > 0 && (
          <>
            Robustesse :{' '}
            <strong className="font-narrow font-bold uppercase tracking-[0.06em] text-ink dark:text-snow">
              {PASSWORD_STRENGTH_LABEL[level as 1 | 2 | 3 | 4]}
            </strong>
            {hint && <span> · {hint}</span>}
          </>
        )}
      </p>
    </div>
  );
}
