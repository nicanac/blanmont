import React from 'react';
import { EyeIcon, EyeSlashIcon } from '@heroicons/react/24/outline';

/** Eye button laid over the right end of a password field: shows or hides what was typed. */
export function PasswordToggle({
  shown,
  onToggle,
}: {
  shown: boolean;
  onToggle: () => void;
}): React.ReactElement {
  const Icon = shown ? EyeSlashIcon : EyeIcon;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={shown ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
      className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center p-2 text-ink-3 transition-colors hover:text-ink dark:text-snow-3 dark:hover:text-white"
    >
      <Icon className="size-5" aria-hidden="true" />
    </button>
  );
}
