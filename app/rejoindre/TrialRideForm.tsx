'use client';

import { fieldClass, labelClass } from '@/app/components/ui/Field';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import type { WeekendTimes } from '@/app/lib/weekendSchedule';
import type { TrialSaturday } from '@/app/lib/trial-saturdays';

import React, { useState } from 'react';
import {
  CheckCircleIcon,
  PaperAirplaneIcon,
  MapPinIcon,
} from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import { Button } from '../components/ui/Button';
import { getBrusselsTodayIso } from '../utils/date';
import { TRIAL_RIDES_WORD_CAPITAL } from '../constants/trial-rides';
import {
  BIKE_TYPES,
  EXPERIENCE_LEVELS,
  PACE_GROUPS,
  type BikeType,
  type ExperienceLevel,
  type CyclingGroup,
} from '@/app/constants/cycling';

/** The published speed of a road group: one list for the whole site. */
const paceOf = (id: CyclingGroup): string => PACE_GROUPS.find((g) => g.id === id)?.speed ?? '';

const GROUPS = [
  { id: 'A', name: 'Groupe A', speed: paceOf('A'), desc: 'Sportif et rythmé' },
  { id: 'B', name: 'Groupe B', speed: paceOf('B'), desc: 'Cœur du peloton' },
  { id: 'BC', name: 'Groupe BC', speed: paceOf('BC'), desc: 'Allure intermédiaire' },
  { id: 'C', name: 'Groupe C', speed: paceOf('C'), desc: 'Rando et progression' },
  { id: 'VTT', name: 'Groupe VTT', speed: 'Chemins et bois', desc: 'Sentiers techniques' },
  { id: 'Gravel', name: 'Groupe Gravel', speed: 'Chemins & routes', desc: 'Chemins empierrés' },
] as const;

/** Selected option of a radio group: the ink pill-active pair, never red (one red action per view). */
const SELECTED_PILL = 'border-ink bg-ink text-white dark:border-snow dark:bg-snow dark:text-night';

export default function TrialRideForm({
  times,
  saturdays = [],
}: {
  times: WeekendTimes;
  /** The next Saturdays as slot buttons (date, departure, wind, riders announced); they fill the date field. */
  saturdays?: ReadonlyArray<TrialSaturday>;
}): React.ReactElement {
  const { fullName: groupFullName, label: groupLabel } = useGroupLabels();
  const [formData, setFormData] = useState<{
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    preferredGroup: CyclingGroup;
    bikeType: BikeType;
    experienceLevel: ExperienceLevel;
    firstRideDate: string;
    message: string;
  }>({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    preferredGroup: 'B',
    bikeType: 'Route',
    experienceLevel: 'Intermédiaire',
    firstRideDate: '',
    message: '',
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/rejoindre', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      const data = await res.json();

      if (!res.ok || data.error) {
        throw new Error(data.error || 'Erreur lors de l\'envoi de la demande');
      }

      setIsSubmitted(true);
      toast.success('Demande enregistrée. Un capitaine de route va vous contacter.');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Impossible d\'enregistrer votre demande. Veuillez réessayer.';
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSubmitted) {
    return (
      <div className="rounded-lg border border-line dark:border-night-line bg-white dark:bg-night-2 p-8 sm:p-10 shadow-xs text-center space-y-6 animate-fadeIn">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-vert/10 text-vert border border-vert/20">
          <CheckCircleIcon className="h-8 w-8 md:h-8 md:w-8" />
        </div>

        <div className="space-y-2 max-w-md mx-auto">
          <h3 className="text-2xl font-extrabold text-ink dark:text-white tracking-tight">
            Demande d&apos;essai bien reçue
          </h3>
          <p className="text-sm text-ink-3 dark:text-snow-3 leading-relaxed">
            Merci <strong className="text-ink dark:text-white">{formData.firstName}</strong>. Un capitaine de route du {groupFullName(formData.preferredGroup)} prendra contact avec vous par e-mail ou téléphone avant votre première sortie.
          </p>
        </div>

        <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5 max-w-lg mx-auto text-left space-y-3 text-xs text-ink-2 dark:text-snow-2">
          <div className="font-bold uppercase tracking-wider text-ink dark:text-white flex items-center gap-1.5">
            <MapPinIcon className="h-4 w-4 text-brand" />
            <span>Rappel du rendez-vous</span>
          </div>
          <p>
            • <strong>Lieu</strong> : Place de Blanmont (en face de l&apos;église Saint-Martin)
          </p>
          <p>
            • <strong>Horaire</strong> :{' '}
            {times.saturdayMeeting
              ? `Samedi à ${times.saturdayMeeting} (départ du peloton à ${times.saturdayDeparture} précises)`
              : `Samedi, départ du peloton à ${times.saturdayDeparture} précises`}
          </p>
          <p>
            • <strong>Équipement indispensable</strong> : Casque rigide obligatoire, vélo en ordre mécanique, 2 chambres à air de rechange.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setIsSubmitted(false);
            setFormData({
              firstName: '',
              lastName: '',
              email: '',
              phone: '',
              preferredGroup: 'B',
              bikeType: 'Route',
              experienceLevel: 'Intermédiaire',
              firstRideDate: '',
              message: '',
            });
          }}
          className="inline-flex items-center justify-center gap-2 rounded-md border border-line dark:border-night-line bg-white dark:bg-night-2 px-5 py-2.5 min-h-[44px] text-xs font-semibold uppercase tracking-wider text-ink dark:text-white hover:bg-paper-2 dark:hover:bg-night-3 transition-colors"
        >
          <span>Envoyer une autre demande</span>
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-lg border border-line dark:border-night-line bg-white dark:bg-night-2 p-6 sm:p-10 shadow-xs space-y-8"
    >
      <div className="space-y-1.5 border-b border-line dark:border-night-line pb-6">
        <h3 className="text-xl sm:text-2xl font-bold text-ink dark:text-white tracking-tight">
          Réservez votre première sortie d&apos;essai gratuite
        </h3>
        <p className="text-xs sm:text-sm text-ink-3 dark:text-snow-3">
          Sans engagement &bull; {TRIAL_RIDES_WORD_CAPITAL} sorties d&apos;essai gratuites &bull; Encadré par un capitaine de route
        </p>
      </div>

      {/* Speed Group Selector */}
      <div className="space-y-3">
        <div id="trial-group-label" className="block text-xs font-bold uppercase tracking-wider text-ink dark:text-white">
          1. Quel groupe d&apos;allure souhaitez-vous tester ? *
        </div>
        <div role="radiogroup" aria-labelledby="trial-group-label" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {GROUPS.map((g) => {
            const isSelected = formData.preferredGroup === g.id;
            return (
              <button
                key={g.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => setFormData({ ...formData, preferredGroup: g.id })}
                className={`flex flex-col text-left p-3.5 rounded-md border transition-all cursor-pointer min-h-[44px] ${
                  isSelected
                    ? 'border-ink bg-white text-ink ring-1 ring-ink dark:border-snow dark:bg-night-2 dark:text-snow dark:ring-snow'
                    : 'border-line dark:border-night-line bg-paper dark:bg-night-2 text-ink-3 dark:text-snow-3 hover:border-ink/30 dark:hover:border-white/30'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-sm text-ink dark:text-white">{groupFullName(g.id)}</span>
                  <span
                    className={`h-2 w-2 rounded-full ${isSelected ? 'bg-ink dark:bg-snow' : 'bg-transparent'}`}
                  />
                </div>
                <span className="text-xs font-semibold tabular-nums text-ink-2 dark:text-snow-2">{g.speed}</span>
                <span className="text-xs text-ink-3 dark:text-snow-3 mt-0.5">{g.desc}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bike Type & Level */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <div className="space-y-2">
          <div id="trial-bike-label" className="block text-xs font-bold uppercase tracking-wider text-ink dark:text-white">
            2. Type de vélo utilisé
          </div>
          <div role="radiogroup" aria-labelledby="trial-bike-label" className="grid grid-cols-2 gap-2">
            {BIKE_TYPES.map((b) => {
              const isSelected = formData.bikeType === b;
              return (
                <button
                  key={b}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setFormData({ ...formData, bikeType: b })}
                  className={`px-3 py-2.5 text-xs font-semibold rounded-md border text-center transition-colors cursor-pointer min-h-[44px] flex items-center justify-center ${
                    isSelected
                      ? SELECTED_PILL
                      : 'border-line dark:border-night-line bg-paper dark:bg-night-2 text-ink-2 dark:text-snow-2 hover:bg-paper-2'
                  }`}
                >
                  {b}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div id="trial-level-label" className="block text-xs font-bold uppercase tracking-wider text-ink dark:text-white">
            3. Votre niveau / habitude
          </div>
          <div role="radiogroup" aria-labelledby="trial-level-label" className="grid grid-cols-2 gap-2">
            {EXPERIENCE_LEVELS.map((lvl) => {
              const isSelected = formData.experienceLevel === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setFormData({ ...formData, experienceLevel: lvl })}
                  className={`px-3 py-2.5 text-xs font-semibold rounded-md border text-center transition-colors cursor-pointer min-h-[44px] flex items-center justify-center ${
                    isSelected
                      ? SELECTED_PILL
                      : 'border-line dark:border-night-line bg-paper dark:bg-night-2 text-ink-2 dark:text-snow-2 hover:bg-paper-2'
                  }`}
                >
                  {lvl}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Date & Contact Information */}
      <div className="space-y-4 pt-2">
        <div className="block text-xs font-bold uppercase tracking-wider text-ink dark:text-white">
          4. Vos coordonnées pour vous accueillir
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="trial-lastName" className={labelClass}>
              Nom *
            </label>
            <input
              id="trial-lastName"
              type="text"
              required
              autoComplete="family-name"
              value={formData.lastName}
              onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
              placeholder="ex. : Dupont"
              className={fieldClass}
            />
          </div>

          <div>
            <label htmlFor="trial-firstName" className={labelClass}>
              Prénom *
            </label>
            <input
              id="trial-firstName"
              type="text"
              required
              autoComplete="given-name"
              value={formData.firstName}
              onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
              placeholder="ex. : Jean"
              className={fieldClass}
            />
          </div>

          <div>
            <label htmlFor="trial-email" className={labelClass}>
              Adresse e-mail *
            </label>
            <input
              id="trial-email"
              type="email"
              required
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              placeholder="ex. : jean.dupont@email.be"
              className={fieldClass}
            />
          </div>

          <div>
            <label htmlFor="trial-phone" className={labelClass}>
              Numéro de téléphone / GSM *
            </label>
            <input
              id="trial-phone"
              type="tel"
              required
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              placeholder="ex. : +32 470 12 34 56"
              className={fieldClass}
            />
          </div>

          {saturdays.length > 0 && (
            <div className="space-y-2 sm:col-span-2">
              <div id="trial-saturday-label" className={labelClass}>
                Les prochains samedis
              </div>
              <div role="group" aria-labelledby="trial-saturday-label" className="grid gap-2 sm:grid-cols-3">
                {saturdays.map((s) => {
                  const isSelected = formData.firstRideDate === s.iso;
                  return (
                    <button
                      key={s.iso}
                      type="button"
                      aria-pressed={isSelected}
                      data-saturday={s.iso}
                      onClick={() => setFormData({ ...formData, firstRideDate: isSelected ? '' : s.iso })}
                      className={`flex min-h-[44px] cursor-pointer flex-col gap-1 rounded-md border p-3 text-left transition-colors ${
                        isSelected
                          ? 'border-ink bg-white text-ink ring-1 ring-ink dark:border-snow dark:bg-night-2 dark:text-snow dark:ring-snow'
                          : 'border-line bg-paper text-ink-2 hover:border-ink/30 dark:border-night-line dark:bg-night-2 dark:text-snow-2 dark:hover:border-snow-3'
                      }`}
                    >
                      <span className="font-narrow text-sm font-bold uppercase tracking-[0.06em] text-ink dark:text-snow">
                        {s.label}
                      </span>
                      <span className="text-xs font-semibold tabular-nums">
                        {s.meeting ? `Rendez-vous ${s.meeting} · départ ${s.departure}` : `Départ ${s.departure}`}
                      </span>
                      {s.ride && <span className="truncate text-xs text-ink-3 dark:text-snow-3">{s.ride.location}</span>}
                      {(s.wind || s.riders != null) && (
                        <span className="flex flex-wrap gap-x-3 text-xs tabular-nums text-ink-3 dark:text-snow-3">
                          {s.wind && (
                            <span>
                              Vent {s.wind.cardinal} {s.wind.kmh}&nbsp;km/h
                            </span>
                          )}
                          {s.riders != null && (
                            <span>
                              {s.riders} cycliste{s.riders > 1 ? 's' : ''} annoncé{s.riders > 1 ? 's' : ''}
                            </span>
                          )}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label htmlFor="trial-firstRideDate" className={labelClass}>
              Date envisagée pour votre premier samedi (optionnel)
            </label>
            <input
              id="trial-firstRideDate"
              type="date"
              min={getBrusselsTodayIso()}
              value={formData.firstRideDate}
              onChange={(e) => setFormData({ ...formData, firstRideDate: e.target.value })}
              className={fieldClass}
            />
          </div>
        </div>

        <div>
          <label htmlFor="trial-message" className={labelClass}>
            Remarques ou questions éventuelles pour les capitaines
          </label>
          <textarea
            id="trial-message"
            rows={3}
            value={formData.message}
            onChange={(e) => setFormData({ ...formData, message: e.target.value })}
            placeholder={`Ex : Je roule habituellement seul à 27 km/h, j'aimerais tester le peloton en groupe ${groupLabel('B')}...`}
            className={fieldClass}
          />
        </div>
      </div>

      {/* Submit Button */}
      <div className="pt-2">
        <Button
          type="submit"
          className="w-full sm:w-auto"
          isLoading={isSubmitting}
          rightIcon={PaperAirplaneIcon}
        >
          {isSubmitting ? 'Enregistrement en cours...' : "Confirmer ma demande d'essai gratuite"}
        </Button>
      </div>
    </form>
  );
}
