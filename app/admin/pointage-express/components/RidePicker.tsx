'use client';

import React from 'react';
import type { CalendarEvent } from '@/app/types';
import { formatDateWeekday, formatDistances } from '@/app/utils/format';
import { Select } from '@/app/components/ui/Select';
import { cn } from '@/app/utils/cn';
import { adminInputClass } from '../../components/admin-field-classes';

// A plain function, not a component: the club Select reads its `option` children directly.
function rideOption(evt: CalendarEvent, undatedLabel?: string): React.ReactElement {
  return (
    <option key={evt.id} value={evt.id}>
      {formatDateWeekday(evt.isoDate) || undatedLabel} — {evt.location || evt.group || 'Sortie Club'}{' '}
      {evt.distances ? `(${formatDistances(evt.distances)})` : ''}
    </option>
  );
}

/** The ride picker of the start sheet: today and upcoming, past, then undated events. */
export default function RidePicker({
  value,
  onChange,
  upcomingEvents,
  pastEvents,
  otherEvents,
  empty,
}: {
  value: string;
  onChange: (eventId: string) => void;
  upcomingEvents: CalendarEvent[];
  pastEvents: CalendarEvent[];
  otherEvents: CalendarEvent[];
  /** No event at all: the picker is disabled and says so. */
  empty: boolean;
}): React.ReactElement {
  return (
    <div className="relative w-full sm:max-w-md">
      <Select
        id="express-event-select"
        aria-label="Sortie sélectionnée pour le pointage"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={empty}
        className={cn(adminInputClass, 'appearance-none pr-9 font-semibold tabular-nums')}
      >
        {upcomingEvents.length > 0 && (
          <optgroup label="Sorties du jour & à venir">
            {upcomingEvents.map((evt) => rideOption(evt))}
          </optgroup>
        )}
        {pastEvents.length > 0 && (
          <optgroup label="Sorties passées">
            {pastEvents.map((evt) => rideOption(evt))}
          </optgroup>
        )}
        {otherEvents.length > 0 && (
          <optgroup label="Autres événements">
            {otherEvents.map((evt) => rideOption(evt, 'Date indéfinie'))}
          </optgroup>
        )}
        {empty && <option value="">Aucune sortie disponible</option>}
      </Select>
    </div>
  );
}
