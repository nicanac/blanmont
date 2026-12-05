'use client';

import React from 'react';
import { MagnifyingGlassIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { cn } from '@/app/utils/cn';
import FilterChips from '../../components/FilterChips';
import { adminInputClass } from '../../components/admin-field-classes';
import { adminEyebrowClass } from '../../components/admin-ui';
import type { GroupFilter, StatusFilter } from '../lib/pointage-express';

export interface FilterOption<T extends string> {
  value: T;
  label: string;
  count: number;
}

/** Search box and the two filter rows of the roster (check-in state, then usual group). */
export default function RosterFilters({
  searchQuery,
  onSearch,
  status,
  onStatus,
  statusOptions,
  group,
  onGroup,
  groupOptions,
}: {
  searchQuery: string;
  onSearch: (q: string) => void;
  status: StatusFilter;
  onStatus: (s: StatusFilter) => void;
  statusOptions: FilterOption<StatusFilter>[];
  group: GroupFilter;
  onGroup: (g: GroupFilter) => void;
  groupOptions: FilterOption<GroupFilter>[];
}): React.ReactElement {
  return (
    <search className="space-y-3">
      {/* Search Input */}
      <div className="relative">
        <MagnifyingGlassIcon
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3 dark:text-snow-3"
          aria-hidden="true"
        />
        <input
          id="express-member-search"
          type="text"
          aria-label="Rechercher un coureur pour le pointage"
          value={searchQuery}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Rechercher un coureur (nom, prénom, GSM)…"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          className={cn(adminInputClass, 'pl-9 pr-11')}
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearch('')}
            aria-label="Effacer la recherche"
            className="absolute right-1 top-1/2 inline-flex min-h-9 min-w-9 -translate-y-1/2 items-center justify-center text-ink-3 hover:text-ink dark:hover:text-snow"
          >
            <XMarkIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Filters: check-in state, then usual group. Both rows wrap, nothing hides off-screen. */}
      <div className="grid grid-cols-1 items-center gap-y-2 sm:grid-cols-[3.75rem_1fr] sm:gap-x-2">
        <span className={cn(adminEyebrowClass, 'hidden sm:block')} aria-hidden="true">
          Statut
        </span>
        <FilterChips<StatusFilter>
          label="Filtrer par statut de pointage"
          size="sm"
          value={status}
          onChange={onStatus}
          options={statusOptions}
        />
        <span className={cn(adminEyebrowClass, 'hidden sm:block')} aria-hidden="true">
          Groupe
        </span>
        <FilterChips<GroupFilter>
          label="Filtrer par groupe"
          size="sm"
          value={group}
          onChange={onGroup}
          options={groupOptions}
        />
      </div>
    </search>
  );
}
