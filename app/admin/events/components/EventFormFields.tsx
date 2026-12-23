'use client';

import React from 'react';
import AdminSection from '@/app/admin/components/AdminSection';
import {
  adminInputClass,
  adminLabelClass,
  adminTextareaClass,
} from '@/app/admin/components/admin-field-classes';
import EventTraceFields, { type EventTraceValue } from './EventTraceFields';
import { Select } from '@/app/components/ui/Select';
import { withStoredValue } from '@/app/utils/stored-option';

const EVENT_GROUPS = ['Blanmont', 'Gravel', 'VTT', 'Spécial'] as const;

/** The stored fields of a ride, as the new and edit forms send them. */
export interface EventFormData {
  isoDate: string;
  location: string;
  distances: string;
  departure: string;
  address: string;
  remarks: string;
  alternative: string;
  group: string;
}

export const EMPTY_EVENT_FORM: EventFormData = {
  isoDate: '',
  location: '',
  distances: '',
  departure: '',
  address: '',
  remarks: '',
  alternative: '',
  group: 'Blanmont',
};

interface EventFormFieldsProps {
  value: EventFormData;
  onChange: (next: EventFormData) => void;
  traces: EventTraceValue[];
  onTracesChange: (next: EventTraceValue[]) => void;
  onLiveBlockedChange?: (blocked: Record<number, string>) => void;
}

/**
 * Body of the new and edit ride forms, cut like the dashboard: the ride itself in the main band,
 * its GPX traces (one per group or distance) in a card below.
 */
export default function EventFormFields({
  value,
  onChange,
  traces,
  onTracesChange,
  onLiveBlockedChange,
}: EventFormFieldsProps): React.ReactElement {
  const set =
    (key: keyof EventFormData) =>
    (e: { target: { value: string } }): void =>
      onChange({ ...value, [key]: e.target.value });

  return (
    <>
      <AdminSection tone="band" title="La sortie">
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <label htmlFor="isoDate" className={adminLabelClass}>
              Date *
            </label>
            <input
              type="date"
              id="isoDate"
              required
              value={value.isoDate}
              onChange={set('isoDate')}
              className={adminInputClass}
            />
          </div>

          <div>
            <label htmlFor="location" className={adminLabelClass}>
              Lieu *
            </label>
            <input
              type="text"
              id="location"
              required
              value={value.location}
              onChange={set('location')}
              className={adminInputClass}
              placeholder="Blanmont"
            />
          </div>

          <div>
            <label htmlFor="departure" className={adminLabelClass}>
              Heure de départ
            </label>
            <input
              type="text"
              id="departure"
              value={value.departure}
              onChange={set('departure')}
              className={adminInputClass}
              placeholder="8h30"
            />
          </div>

          <div>
            <label htmlFor="distances" className={adminLabelClass}>
              Distances
            </label>
            <input
              type="text"
              id="distances"
              value={value.distances}
              onChange={set('distances')}
              className={adminInputClass}
              placeholder="70/90/110 km"
            />
          </div>

          <div>
            <label htmlFor="group" className={adminLabelClass}>
              Groupe
            </label>
            <Select
              id="group"
              value={value.group}
              onChange={set('group')}
              className={adminInputClass}
            >
              {/* An imported ride may carry another group (« Tous groupes »): it stays visible and chosen. */}
              {withStoredValue(EVENT_GROUPS, value.group).map((group) => (
                <option key={group} value={group}>
                  {group}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label htmlFor="alternative" className={adminLabelClass}>
              Alternative (mauvais temps)
            </label>
            <input
              type="text"
              id="alternative"
              value={value.alternative}
              onChange={set('alternative')}
              className={adminInputClass}
              placeholder="Sortie VTT/Gravel si pluie"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="address" className={adminLabelClass}>
              Adresse
            </label>
            <input
              type="text"
              id="address"
              value={value.address}
              onChange={set('address')}
              className={adminInputClass}
              placeholder="Place de la Féchère, 1450 Chastre"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="remarks" className={adminLabelClass}>
              Remarques
            </label>
            <textarea
              id="remarks"
              rows={3}
              value={value.remarks}
              onChange={set('remarks')}
              className={adminTextareaClass}
              placeholder="Informations supplémentaires…"
            />
          </div>
        </div>
      </AdminSection>

      {/* Traces: one per group or distance, each a catalog trace (#255) or a link typed by hand */}
      <AdminSection tone="card" title="Traces GPX">
        <div className="grid gap-5 md:grid-cols-2">
          <EventTraceFields
            value={traces}
            onChange={onTracesChange}
            distances={value.distances}
            onLiveBlockedChange={onLiveBlockedChange}
          />
        </div>
      </AdminSection>
    </>
  );
}
