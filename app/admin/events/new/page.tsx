'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import EventTraceFields, { type EventTraceValue } from '../components/EventTraceFields';
import { emptyRideTraceRow } from '@/app/lib/ride-traces';
import AdminPageHeader from '../../components/AdminPageHeader';
import AdminFormActions from '../../components/AdminFormActions';
import { adminInputClass, adminLabelClass } from '../../components/AdminFields';

export default function NewEventPage(): React.ReactElement {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    isoDate: '',
    location: '',
    distances: '',
    departure: '',
    address: '',
    remarks: '',
    alternative: '',
    group: 'Blanmont',
  });
  // One trace per group or distance; the first is the ride's main trace.
  const [traces, setTraces] = useState<EventTraceValue[]>(() => [emptyRideTraceRow()]);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/admin/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formData, traces }),
      });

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
        title="Nouvel événement"
        description="Ajouter une sortie au calendrier."
      />

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-6">
          <div className="grid gap-6 md:grid-cols-2">
            {/* Date */}
            <div>
              <label htmlFor="isoDate" className={adminLabelClass}>
                Date *
              </label>
              <input
                type="date"
                id="isoDate"
                required
                value={formData.isoDate}
                onChange={(e) => setFormData({ ...formData, isoDate: e.target.value })}
                className={adminInputClass}
              />
            </div>

            {/* Location */}
            <div>
              <label htmlFor="location" className={adminLabelClass}>
                Lieu *
              </label>
              <input
                type="text"
                id="location"
                required
                value={formData.location}
                onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                className={adminInputClass}
                placeholder="Blanmont"
              />
            </div>

            {/* Departure */}
            <div>
              <label htmlFor="departure" className={adminLabelClass}>
                Heure de départ
              </label>
              <input
                type="text"
                id="departure"
                value={formData.departure}
                onChange={(e) => setFormData({ ...formData, departure: e.target.value })}
                className={adminInputClass}
                placeholder="09:00"
              />
            </div>

            {/* Distances */}
            <div>
              <label htmlFor="distances" className={adminLabelClass}>
                Distances
              </label>
              <input
                type="text"
                id="distances"
                value={formData.distances}
                onChange={(e) => setFormData({ ...formData, distances: e.target.value })}
                className={adminInputClass}
                placeholder="70/90/110 km"
              />
            </div>

            {/* Address */}
            <div className="md:col-span-2">
              <label htmlFor="address" className={adminLabelClass}>
                Adresse
              </label>
              <input
                type="text"
                id="address"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                className={adminInputClass}
                placeholder="Place de Blanmont, 1315 Incourt"
              />
            </div>

            {/* Alternative */}
            <div className="md:col-span-2">
              <label htmlFor="alternative" className={adminLabelClass}>
                Alternative (mauvais temps)
              </label>
              <input
                type="text"
                id="alternative"
                value={formData.alternative}
                onChange={(e) => setFormData({ ...formData, alternative: e.target.value })}
                className={adminInputClass}
                placeholder="Sortie VTT/Gravel si pluie"
              />
            </div>

            {/* Remarks */}
            <div className="md:col-span-2">
              <label htmlFor="remarks" className={adminLabelClass}>
                Remarques
              </label>
              <textarea
                id="remarks"
                rows={3}
                value={formData.remarks}
                onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                className={adminInputClass}
                placeholder="Informations supplémentaires..."
              />
            </div>

            {/* Traces: one per group or distance, each a catalog trace (#255) or a link typed by hand */}
            <EventTraceFields value={traces} onChange={setTraces} distances={formData.distances} />

            {/* Group */}
            <div>
              <label htmlFor="group" className={adminLabelClass}>
                Groupe
              </label>
              <select
                id="group"
                value={formData.group}
                onChange={(e) => setFormData({ ...formData, group: e.target.value })}
                className={adminInputClass}
              >
                <option value="Blanmont">Blanmont</option>
                <option value="Gravel">Gravel</option>
                <option value="VTT">VTT</option>
                <option value="Spécial">Spécial</option>
              </select>
            </div>
          </div>
        </div>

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
