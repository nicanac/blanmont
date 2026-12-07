'use client';

import React, { useDeferredValue, useId, useState } from 'react';
import Link from 'next/link';
import { MemberAvatar } from '@/app/components/ui/MemberAvatar';
import { fieldClass, labelClass } from '@/app/components/ui/Field';
import { PHOTO_WIDTH } from '@/app/lib/cloudinary-url';
import type { MessageContact } from '@/app/lib/messages/model';

/** Accents and case ignored: « helene » finds « Hélène ». */
const fold = (s: string): string => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Search box over the club's members; each result opens the conversation with that member. */
export default function ContactPicker({ contacts }: { contacts: MessageContact[] }): React.ReactElement {
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query);
  const inputId = useId();
  const statusId = useId();

  const needle = fold(deferred.trim());
  const results = needle ? contacts.filter((c) => fold(c.name).includes(needle)) : contacts;

  return (
    <div>
      <label htmlFor={inputId} className={labelClass}>
        Rechercher un membre
      </label>
      <input
        id={inputId}
        type="search"
        autoComplete="off"
        enterKeyHint="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-describedby={statusId}
        className={fieldClass}
      />
      <p id={statusId} role="status" className="mt-2 text-xs tabular-nums text-ink-3 dark:text-snow-3">
        {results.length === 0
          ? 'Aucun membre ne correspond.'
          : `${results.length} membre${results.length > 1 ? 's' : ''}`}
      </p>

      {results.length > 0 && (
        <ul className="mt-3 divide-y divide-line rounded-md border border-line bg-white dark:divide-night-line dark:border-night-line dark:bg-night-2">
          {results.map((c) => (
            <li key={c.id}>
              <Link
                href={`/messages/${c.id}`}
                className="flex items-center gap-3 px-4 py-3 text-sm font-semibold text-ink transition-colors duration-150 hover:bg-paper-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand dark:text-snow dark:hover:bg-night-3"
              >
                <MemberAvatar
                  name={c.name}
                  photoUrl={c.photoUrl}
                  width={PHOTO_WIDTH.avatar}
                  sizes="36px"
                  className="size-9 shrink-0 text-xs"
                />
                <span className="truncate">{c.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
