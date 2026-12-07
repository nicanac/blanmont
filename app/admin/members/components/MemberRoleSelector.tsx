'use client';

import React, { useEffect, useState } from 'react';
import { PlusIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { cn } from '@/app/utils/cn';
import { adminInputClass } from '@/app/admin/components/AdminFields';
import { adminEyebrowClass } from '@/app/admin/components/admin-ui';
import {
  CLUB_ROLES,
  hasClubRole,
  toggleClubRole,
  extractCustomRoles,
  SUGGESTED_SPECIALTIES,
  foldRole,
} from '@/app/constants/roles';
import { getCreatedRoleNamesAction } from '../actions';

interface MemberRoleSelectorProps {
  roles: string[];
  onChange: (roles: string[]) => void;
}

export default function MemberRoleSelector({
  roles,
  onChange,
}: MemberRoleSelectorProps): React.ReactElement {
  const [customInput, setCustomInput] = useState('');
  const customRoles = extractCustomRoles(roles);
  // Roles created on /admin/acces come first: picking one spells it exactly as the access matrix does.
  const [createdRoles, setCreatedRoles] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    getCreatedRoleNamesAction()
      .then((names) => live && setCreatedRoles(names))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  const suggestions = [...createdRoles, ...SUGGESTED_SPECIALTIES].filter(
    (name, i, all) => all.findIndex((n) => foldRole(n) === foldRole(name)) === i
  );

  /** Family of a standard role, printed beside its name. */
  const getRoleCategory = (key: string): string => {
    switch (key) {
      case 'Capitaine de Route':
        return 'Peloton & terrain';
      case 'Président':
      case 'Trésorier':
      case 'Secrétaire':
        return 'Bureau & comité';
      case 'Admin':
        return 'Back-office';
      case 'Member':
      default:
        return 'Adhérent';
    }
  };

  const handleToggle = (roleKey: string): void => {
    const isCurrentlyActive = hasClubRole(roles, roleKey);
    const updated = toggleClubRole(roles, roleKey, !isCurrentlyActive);
    onChange(updated);
  };

  const handleAddCustomRole = (roleToAdd?: string): void => {
    const roleName = (roleToAdd || customInput).trim();
    if (!roleName) return;

    // Check if already exists in custom roles (case-insensitive)
    const exists = customRoles.some((r) => r.toLowerCase() === roleName.toLowerCase());
    if (!exists) {
      onChange([...roles, roleName]);
    }
    setCustomInput('');
  };

  const handleRemoveCustomRole = (roleToRemove: string): void => {
    const updated = roles.filter(
      (r) => r.toLowerCase().trim() !== roleToRemove.toLowerCase().trim()
    );
    onChange(updated);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddCustomRole();
    }
  };

  return (
    <div className="space-y-5">
      {/* Standard roles: one compact checkbox row each (name, family, what it opens). */}
      <fieldset>
        <legend className="sr-only">Rôles du club</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {CLUB_ROLES.map((roleDef) => {
            const isActive = hasClubRole(roles, roleDef.key);
            return (
              <label
                key={roleDef.key}
                className={cn(
                  'flex cursor-pointer select-none items-start gap-3 rounded-md border px-3 py-2.5 transition-colors',
                  isActive
                    ? 'border-ink bg-paper-2 dark:border-snow-3 dark:bg-night'
                    : 'border-line bg-white hover:border-ink-3 dark:border-night-line dark:bg-night-2 dark:hover:border-snow-3'
                )}
              >
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={() => handleToggle(roleDef.key)}
                  className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-brand"
                />
                <span className="min-w-0">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-xs font-bold text-ink dark:text-snow">{roleDef.label}</span>
                    <span className="font-narrow text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                      {getRoleCategory(roleDef.key)}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-xs leading-snug text-ink-3 dark:text-snow-3">
                    {roleDef.description}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Specialties (Traceur, Resp. Calendrier, Resp. maillots...): free labels beside the standard roles. */}
      <div className="space-y-2.5 border-t border-line pt-4 dark:border-night-line">
        <p className={adminEyebrowClass}>Spécialités</p>

        {customRoles.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Spécialités du membre">
            {customRoles.map((cRole) => (
              <li
                key={cRole}
                className="inline-flex items-center gap-1 rounded-full border border-line bg-white py-0.5 pl-3 pr-1 text-xs font-semibold text-ink dark:border-night-line dark:bg-night-2 dark:text-snow"
              >
                <span>{cRole}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveCustomRole(cRole)}
                  className="rounded-full p-0.5 text-ink-3 transition-colors hover:bg-paper-2 hover:text-ink dark:text-snow-3 dark:hover:bg-night-3 dark:hover:text-snow"
                  title={`Supprimer ${cRole}`}
                  aria-label={`Supprimer ${cRole}`}
                >
                  <XMarkIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="custom-role-input"
            type="text"
            aria-label="Ajouter un rôle sur mesure"
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ajouter un rôle sur mesure (ex: Traceur, Resp. Calendrier...)"
            className={cn(adminInputClass, 'sm:flex-1')}
          />
          <button
            type="button"
            onClick={() => handleAddCustomRole()}
            disabled={!customInput.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-line bg-white px-4 py-2 font-narrow text-xs font-bold uppercase tracking-wider text-ink transition-colors hover:bg-paper-2 disabled:cursor-not-allowed disabled:opacity-40 dark:border-night-line dark:bg-night-2 dark:text-snow dark:hover:bg-night-3"
          >
            <PlusIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ajouter</span>
          </button>
        </div>

        {/* Quick suggestions, hidden once the member already has them. */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-ink-3 dark:text-snow-3">Suggestions :</span>
          {suggestions.filter(
            (suggestion) => !customRoles.some((r) => foldRole(r) === foldRole(suggestion))
          ).map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => handleAddCustomRole(suggestion)}
              className="inline-flex items-center gap-1 rounded-full border border-dashed border-line-strong px-2 py-0.5 text-xs font-medium text-ink-3 transition-colors hover:border-brand hover:text-brand-strong dark:border-night-line dark:text-snow-3 dark:hover:text-brand-soft"
            >
              <PlusIcon className="h-3 w-3" aria-hidden="true" />
              <span>{suggestion}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
