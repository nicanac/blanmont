'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  firstInvalidEventTrace,
  focusEventTraceField,
  type EventTraceValue,
} from '../components/EventTraceFields';
import EventFormFields, { EMPTY_EVENT_FORM, type EventFormData } from '../components/EventFormFields';
import { emptyRideTraceRow } from '@/app/lib/ride-traces';
import AdminPageHeader from '../../components/AdminPageHeader';
import AdminFormActions from '../../components/AdminFormActions';

interface SameDayRide {
  location?: string;
  departure?: string;
}

export default function NewEventPage(): React.ReactElement {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState<EventFormData>(EMPTY_EVENT_FORM);
  // One trace per group or distance; the first is the ride's main trace.
  const [traces, setTraces] = useState<EventTraceValue[]>(() => [emptyRideTraceRow()]);
  const [liveBlocked, setLiveBlocked] = useState<Record<number, string>>({});

  const save = (allowSameDay: boolean): Promise<Response> =>
    fetch('/api/admin/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...formData, traces, allowSameDay }),
    });

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const invalidTrace = firstInvalidEventTrace(traces, liveBlocked);
    if (invalidTrace) {
      toast.error(invalidTrace.message);
      focusEventTraceField(invalidTrace.index);
      return;
    }
    setIsSubmitting(true);

    try {
      let response = await save(false);
      if (response.status === 409) {
        // Another ride is already on that day: the officer decides whether this is a second one.
        const { sameDay = [] } = (await response.json().catch(() => ({}))) as { sameDay?: SameDayRide[] };
        const list = sameDay.map((r) => [r.location, r.departure].filter(Boolean).join(', ')).join(' ; ');
        if (!window.confirm(`Une sortie existe déjà ce jour-là (${list}). Créer quand même une deuxième sortie ?`)) return;
        response = await save(true);
      }

      if (response.ok) {
        toast.success('Événement créé avec succès !');
        router.push('/admin/events');
        router.refresh();
      } else {
        // 400/404/422 carry a French reason, e.g. a catalog trace deleted meanwhile (#255).
        const body = [400, 404, 422].includes(response.status)
          ? await response.json().catch(() => null)
          : null;
        toast.error(body?.error || "Erreur lors de la création de l'événement");
      }
    } catch (error) {
      console.error('Error creating event:', error);
      toast.error("Erreur lors de la création de l'événement");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        variant="compact"
        backHref="/admin/events"
        backLabel="Retour à la liste des événements"
        title="Nouvelle sortie"
      />

      <form onSubmit={handleSubmit} className="space-y-6">
        <EventFormFields
          value={formData}
          onChange={setFormData}
          traces={traces}
          onTracesChange={setTraces}
          onLiveBlockedChange={setLiveBlocked}
        />

        <AdminFormActions
          cancelHref="/admin/events"
          submitLabel="Créer l’événement"
          submittingLabel="Création…"
          isSubmitting={isSubmitting}
        />
      </form>
    </div>
  );
}
