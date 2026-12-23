'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { updateWeekendPollAction, getSaturdaySortieInfoAction } from '@/app/actions';
import { WeekendPoll, PollCustomQuestion } from '@/app/types';
import AdminPageHeader from '../../../components/AdminPageHeader';
import AdminFormActions from '../../../components/AdminFormActions';
import AdminSection from '../../../components/AdminSection';
import { buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import { adminRowActionClass } from '../../../components/AdminRowActions';
import { adminCheckboxClass } from '../../../components/admin-field-classes';
import { adminEyebrowClass, adminInsetClass, adminTextLinkClass } from '../../../components/admin-ui';
import { formatRideDay } from '@/app/utils/format';
import {
  PlusIcon,
  TrashIcon,
  SparklesIcon,
} from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import { adminInputClass, adminLabelClass, adminTextareaClass } from '../../../components/AdminFields';
import { Select } from '@/app/components/ui/Select';
import { pluralize } from '@/app/utils/format';

interface EditPollFormProps {
  poll: WeekendPoll;
}

export default function EditPollForm({ poll }: EditPollFormProps): React.ReactElement {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isSyncingSortie, setIsSyncingSortie] = useState(false);

  const [weekendIsoDate, setWeekendIsoDate] = useState(poll.weekendIsoDate);
  const [title, setTitle] = useState(poll.title);
  const [description, setDescription] = useState(poll.description || '');
  const [status, setStatus] = useState<'active' | 'draft' | 'closed'>(poll.status);
  const [customQuestions, setCustomQuestions] = useState<PollCustomQuestion[]>(
    poll.customQuestions || []
  );

  const handleSyncSortie = async (): Promise<void> => {
    setIsSyncingSortie(true);
    try {
      const info = await getSaturdaySortieInfoAction(weekendIsoDate);
      if (info && info.found) {
        setTitle(info.suggestedTitle);
        setDescription(info.suggestedDescription);

        if (info.distanceOptions && info.distanceOptions.length > 0) {
          const distanceQuestion: PollCustomQuestion = {
            id: `q-distance-${Date.now()}`,
            title: info.suggestedQuestionTitle || 'Option de distance / parcours (Samedi)',
            options: info.distanceOptions,
            allowMultiple: false,
          };
          setCustomQuestions((prev) => {
            const remaining = prev.filter(
              (q) =>
                !q.title.toLowerCase().includes('distance') &&
                !q.title.toLowerCase().includes('parcours')
            );
            return [distanceQuestion, ...remaining];
          });
        }
        toast.success(
          `Informations de la sortie appliquées : ${info.location} (${pluralize(info.distanceOptions.length, 'distance proposée', 'distances proposées')}).`
        );
      } else {
        toast.info(
          `Aucune sortie spécifique trouvée au calendrier pour le ${formatRideDay(weekendIsoDate)}.`
        );
      }
    } catch (_err) {
      toast.error('Erreur lors de la récupération des détails de la sortie.');
    } finally {
      setIsSyncingSortie(false);
    }
  };

  const handleAddQuestion = (): void => {
    const newQ: PollCustomQuestion = {
      id: `q-${Date.now()}`,
      title: 'Option / Préférence de parcours',
      options: ['Option 1', 'Option 2'],
      allowMultiple: false,
    };
    setCustomQuestions((prev) => [...prev, newQ]);
  };

  const handleUpdateQuestionTitle = (qId: string, val: string): void => {
    setCustomQuestions((prev) =>
      prev.map((q) => (q.id === qId ? { ...q, title: val } : q))
    );
  };

  const handleToggleMultiple = (qId: string): void => {
    setCustomQuestions((prev) =>
      prev.map((q) => (q.id === qId ? { ...q, allowMultiple: !q.allowMultiple } : q))
    );
  };

  const handleAddOption = (qId: string): void => {
    setCustomQuestions((prev) =>
      prev.map((q) =>
        q.id === qId ? { ...q, options: [...q.options, `Option ${q.options.length + 1}`] } : q
      )
    );
  };

  const handleUpdateOption = (qId: string, optIndex: number, val: string): void => {
    setCustomQuestions((prev) =>
      prev.map((q) => {
        if (q.id !== qId) return q;
        const opts = [...q.options];
        opts[optIndex] = val;
        return { ...q, options: opts };
      })
    );
  };

  const handleDeleteOption = (qId: string, optIndex: number): void => {
    setCustomQuestions((prev) =>
      prev.map((q) => {
        if (q.id !== qId) return q;
        return { ...q, options: q.options.filter((_, i) => i !== optIndex) };
      })
    );
  };

  const handleDeleteQuestion = (qId: string): void => {
    setCustomQuestions((prev) => prev.filter((q) => q.id !== qId));
  };

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();

    startTransition(async () => {
      try {
        const res = await updateWeekendPollAction(poll.id, {
          title,
          weekendIsoDate,
          description: description.trim() || undefined,
          status,
          customQuestions: customQuestions.length > 0 ? customQuestions : undefined,
        });

        if (res.success) {
          toast.success('Sondage mis à jour avec succès !');
          router.push(`/admin/sondages/${poll.id}`);
          router.refresh();
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        toast.error(`Erreur : ${msg}`);
      }
    });
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        variant="compact"
        backHref={`/admin/sondages/${poll.id}`}
        backLabel="Retour au sondage"
        title="Modifier le sondage"
      />

      <form onSubmit={handleSubmit} className="space-y-6">
        <AdminSection
          tone="band"
          title="Informations générales"
          aside={
            <button
              type="button"
              disabled={isSyncingSortie}
              onClick={handleSyncSortie}
              className={cn(buttonVariants({ variant: 'admin-secondary', size: 'sm' }), 'disabled:opacity-50')}
              title="Récupérer et réappliquer les informations de la sortie au calendrier pour cette date"
            >
              {isSyncingSortie ? (
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-brand border-t-transparent" aria-hidden="true" />
              ) : (
                <SparklesIcon className="h-4 w-4 text-brand" aria-hidden="true" />
              )}
              <span>Recharger depuis la sortie du samedi</span>
            </button>
          }
        >
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="poll-edit-weekend-date" className={adminLabelClass}>
                  Date cible du week-end (samedi) *
                </label>
                <input
                  id="poll-edit-weekend-date"
                  type="date"
                  required
                  value={weekendIsoDate}
                  onChange={(e) => setWeekendIsoDate(e.target.value)}
                  className={adminInputClass}
                />
              </div>

              <div>
                <label htmlFor="poll-edit-status" className={adminLabelClass}>
                  Statut du sondage *
                </label>
                <Select
                  id="poll-edit-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'active' | 'draft' | 'closed')}
                  className={adminInputClass}
                >
                  <option value="active">Actif (Ouvert aux réponses)</option>
                  <option value="draft">Brouillon (Non visible)</option>
                  <option value="closed">Clôturé (Fermé aux réponses)</option>
                </Select>
              </div>
            </div>

            <div>
              <label htmlFor="poll-edit-title" className={adminLabelClass}>
                Titre du sondage *
              </label>
              <input
                id="poll-edit-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={adminInputClass}
              />
            </div>

            <div>
              <label htmlFor="poll-edit-description" className={adminLabelClass}>
                Description / Consignes pour le peloton
              </label>
              <textarea
                id="poll-edit-description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={adminTextareaClass}
              />
            </div>
          </div>
        </AdminSection>

        <AdminSection
          tone="card"
          title="Questions QCM"
          aside={
            <button
              type="button"
              onClick={handleAddQuestion}
              className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}
            >
              <PlusIcon className="h-4 w-4 text-brand" aria-hidden="true" />
              <span>Ajouter une question</span>
            </button>
          }
        >
          {customQuestions.length === 0 ? (
            <p className="text-xs text-ink-3 dark:text-snow-3">Aucune question supplémentaire.</p>
          ) : (
            <div className="space-y-4">
              {customQuestions.map((q, qIndex) => (
                <div key={q.id} className={cn(adminInsetClass, 'space-y-3 p-4')}>
                  <div className="flex items-center justify-between gap-3">
                    <span className={adminEyebrowClass}>Question #{qIndex + 1}</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteQuestion(q.id)}
                      className={cn(adminRowActionClass, 'hover:text-brand-strong dark:hover:text-brand-soft')}
                      title="Supprimer cette question"
                      aria-label="Supprimer cette question"
                    >
                      <TrashIcon className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <input
                    id={`poll-edit-q-title-${q.id}`}
                    type="text"
                    aria-label={`Intitulé de la question #${qIndex + 1}`}
                    value={q.title}
                    onChange={(e) => handleUpdateQuestionTitle(q.id, e.target.value)}
                    className={adminInputClass}
                  />

                  {/* Options */}
                  <div className="space-y-2">
                    <span className={cn(adminEyebrowClass, 'block')}>Options de réponse</span>
                    {q.options.map((opt, optIdx) => (
                      <div key={optIdx} className="flex items-center gap-2">
                        <input
                          id={`poll-edit-q-${q.id}-opt-${optIdx}`}
                          type="text"
                          aria-label={`Option de réponse #${optIdx + 1} pour ${q.title || 'la question'}`}
                          value={opt}
                          onChange={(e) => handleUpdateOption(q.id, optIdx, e.target.value)}
                          className={cn(adminInputClass, 'min-h-9 py-1.5 text-xs')}
                        />
                        {q.options.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteOption(q.id, optIdx)}
                            className={cn(adminRowActionClass, 'hover:text-brand-strong dark:hover:text-brand-soft')}
                            title="Supprimer cette option"
                            aria-label="Supprimer cette option"
                          >
                            <TrashIcon className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    ))}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <button type="button" onClick={() => handleAddOption(q.id)} className={adminTextLinkClass}>
                        <PlusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Ajouter une option</span>
                      </button>

                      <label
                        htmlFor={`poll-edit-q-${q.id}-multiple`}
                        className="flex cursor-pointer items-center gap-2 text-xs text-ink-2 dark:text-snow-2"
                      >
                        <input
                          id={`poll-edit-q-${q.id}-multiple`}
                          type="checkbox"
                          checked={q.allowMultiple || false}
                          onChange={() => handleToggleMultiple(q.id)}
                          className={adminCheckboxClass}
                        />
                        <span>Autoriser plusieurs choix</span>
                      </label>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </AdminSection>

        <AdminFormActions
          cancelHref={`/admin/sondages/${poll.id}`}
          submitLabel="Enregistrer les modifications"
          isSubmitting={isPending}
        />
      </form>
    </div>
  );
}
