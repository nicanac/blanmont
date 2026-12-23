'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { use } from 'react';
import { toast } from 'sonner';
import {
  firstInvalidEventTrace,
  focusEventTraceField,
  type EventTraceValue,
} from '../../components/EventTraceFields';
import EventFormFields, { EMPTY_EVENT_FORM, type EventFormData } from '../../components/EventFormFields';
import { emptyRideTraceRow, rideTraceRows } from '@/app/lib/ride-traces';
import { Spinner } from '@/app/components/ui/Spinner';
import AdminPageHeader from '../../../components/AdminPageHeader';
import AdminRecordUnavailable, { type RecordLoadFailure } from '../../../components/AdminRecordUnavailable';
import AdminFormActions from '../../../components/AdminFormActions';

interface EditEventPageProps {
  params: Promise<{ id: string }>;
}

export default function EditEventPage({ params }: EditEventPageProps): React.ReactElement {
  const { id } = use(params);
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [failure, setFailure] = useState<RecordLoadFailure | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState<EventFormData>(EMPTY_EVENT_FORM);
  // One trace per group or distance; the first is the ride's main trace.
  const [traces, setTraces] = useState<EventTraceValue[]>(() => [emptyRideTraceRow()]);
  const [liveBlocked, setLiveBlocked] = useState<Record<number, string>>({});

  useEffect(() => {
    const fetchEvent = async (): Promise<void> => {
      try {
        const response = await fetch(`/api/admin/events/${id}`);
        if (response.ok) {
          const data = await response.json();
          setFormData({
            isoDate: data.isoDate || '',
            location: data.location || '',
            distances: data.distances || '',
            departure: data.departure || '',
            address: data.address || '',
            remarks: data.remarks || '',
            alternative: data.alternative || '',
            group: data.group || 'Blanmont',
          });
          setTraces(rideTraceRows(data));
        } else {
          setFailure(response.status === 404 ? 'missing' : 'failed');
        }
      } catch (error) {
        console.error('Error fetching event:', error);
        setFailure('failed');
      } finally {
        setIsLoading(false);
      }
    };

    fetchEvent();
  }, [id]);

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
      const response = await fetch(`/api/admin/events/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formData, traces }),
      });

      if (response.ok) {
        toast.success('Événement mis à jour avec succès !');
        router.push('/admin/events');
        router.refresh();
      } else {
        // 400/404/422 carry a French reason, e.g. a catalog trace deleted meanwhile (#255).
        const body = [400, 404, 422].includes(response.status)
          ? await response.json().catch(() => null)
          : null;
        toast.error(body?.error || "Erreur lors de la mise à jour de l'événement");
      }
    } catch (error) {
      console.error('Error updating event:', error);
      toast.error("Erreur lors de la mise à jour de l'événement");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Spinner size="md" />
      </div>
    );
  }

  if (failure) {
    return (
      <AdminRecordUnavailable
        failure={failure}
        missingTitle="Cette sortie n’existe plus"
        backHref="/admin/events"
        backLabel="Retour aux sorties"
      />
    );
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        variant="compact"
        backHref="/admin/events"
        backLabel="Retour à la liste des événements"
        title="Modifier la sortie"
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
          submitLabel="Enregistrer"
          isSubmitting={isSubmitting}
        />
      </form>
    </div>
  );
}
