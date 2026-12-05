'use client';

import React from 'react';
import { ChevronDownIcon } from '@heroicons/react/24/outline';
import { PHOTO_WIDTH } from '@/app/lib/cloudinary-url';
import { MemberAvatar } from '@/app/components/ui/MemberAvatar';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import {
  POLL_GROUP_OPTIONS,
  pollGroupName,
  responseGroupKey,
  responseSlots,
  slotsShortLabel,
  type PollSlotInfo,
} from '@/app/lib/poll-slots';
import type { PollResponse } from '@/app/types';

/**
 * One participant of the weekend poll: avatar, name and slots on one line, the comment
 * under it; opened, the member's group and their weekend day by day.
 */
export default function ParticipantCard({
  res,
  open,
  onToggle,
  slotOptions,
}: {
  res: PollResponse;
  open: boolean;
  onToggle: () => void;
  /** Slots offered this weekend, for the day-by-day detail. */
  slotOptions: readonly PollSlotInfo[];
}): React.ReactElement {
  const { label } = useGroupLabels();
  const slots = responseSlots(res);
  const isAbsentRow = slots.length === 0;
  const detailId = `sondage-participant-${res.id}`;
  const groupName = pollGroupName(res, label);
  const groupOption = POLL_GROUP_OPTIONS.find((o) => o.key === responseGroupKey(res));
  const saturday = slotOptions.filter((s) => s.id.startsWith('samedi'));
  const sunday = slotOptions.filter((s) => s.id.startsWith('dimanche'));
  // One line per day: the slot(s) the member rides with their departure, or "ne roule pas".
  const dayLines = [
    { day: 'Samedi', options: saturday },
    { day: 'Dimanche', options: sunday },
  ].map(({ day, options }) => ({
    day,
    rides: options.filter((s) => slots.includes(s.id)),
  }));
  return (
    <li
      className={`rounded-sm border transition-colors ${
        open ? 'col-span-full border-ink dark:border-snow-3' : 'border-line dark:border-night-line'
      } ${
        isAbsentRow
          ? 'bg-paper-2/40 opacity-60 dark:bg-night-3/40'
          : 'bg-paper hover:border-ink dark:bg-night-3 dark:hover:border-snow-3'
      }`}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={detailId}
        onClick={onToggle}
        className="w-full cursor-pointer p-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        {/* One line per participant: avatar, name, slots, chevron. */}
        <div className="flex min-h-[28px] items-center gap-2">
          <MemberAvatar
            name={res.memberName}
            photoUrl={res.memberPhotoUrl}
            width={PHOTO_WIDTH.avatar}
            sizes="36px"
            className="size-9 shrink-0 text-xs"
          />
          <div
            className={`min-w-0 flex-1 font-semiwide text-xs font-extrabold text-ink dark:text-snow ${open ? 'break-words' : 'truncate'}`}
          >
            {res.memberName}
          </div>
          <span className="shrink-0 whitespace-nowrap font-narrow text-xs font-bold text-ink dark:text-snow">
            {slotsShortLabel(slots)}
          </span>
          <ChevronDownIcon
            className={`size-4 shrink-0 text-ink-3 transition-transform dark:text-snow-3 ${open ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </div>
        {!open && res.comment && (
          <p className="mt-1 line-clamp-2 break-words rounded-sm border border-line bg-paper-2 p-2 text-xs italic text-ink-2 dark:border-night-line dark:bg-night-2 dark:text-snow-2">
            &laquo; {res.comment} &raquo;
          </p>
        )}
      </button>
      {open && (
        <dl
          id={detailId}
          className="grid gap-x-6 gap-y-3 border-t border-line p-3 text-xs sm:grid-cols-2 dark:border-night-line"
        >
          <div>
            <dt className="font-narrow font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
              Groupe
            </dt>
            <dd className="mt-0.5 text-ink dark:text-snow">
              <span className="font-semiwide font-extrabold">{groupName}</span>
              {groupOption && (
                <span className="block text-ink-3 dark:text-snow-3">
                  {groupOption.detail.replace('{GR1}', label('A'))}
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt className="font-narrow font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
              Participation ce week-end
            </dt>
            <dd className="mt-0.5 space-y-1 text-ink dark:text-snow">
              {dayLines.map(({ day, rides }) => (
                <div key={day} className="flex flex-wrap gap-x-2">
                  <span className="font-bold">{day}</span>
                  {rides.length > 0 ? (
                    <span>
                      {rides.map((s) => `${s.label.replace(`${day} `, '')} · ${s.departure}`).join(' + ')}
                    </span>
                  ) : (
                    <span className="text-ink-3 dark:text-snow-3">ne roule pas</span>
                  )}
                </div>
              ))}
            </dd>
          </div>
          {res.comment && (
            <div className="sm:col-span-2">
              <dt className="font-narrow font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                Commentaire
              </dt>
              <dd className="mt-0.5 break-words italic text-ink-2 dark:text-snow-2">
                &laquo; {res.comment} &raquo;
              </dd>
            </div>
          )}
        </dl>
      )}
    </li>
  );
}
