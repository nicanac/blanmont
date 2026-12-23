'use client';

import GroupList from '@/app/components/shared/GroupList';

import React, { useState, useEffect, useTransition, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { createWeekendPollAction, getPollsReplacedAction, getSaturdaySortieInfoAction } from '@/app/actions';
import type { ReplacedPoll } from '@/app/actions/polls';
import { PollCustomQuestion } from '@/app/types';
import type { SaturdaySortieInfo } from '@/app/lib/sondage-helpers';
import { weekendPollTitle } from '@/app/lib/pollTitle';
import AdminPageHeader from '../../components/AdminPageHeader';
import AdminFormActions from '../../components/AdminFormActions';
import { buttonVariants } from '@/app/components/ui/Button';
import AdminSection from '../../components/AdminSection';
import Badge from '@/app/components/ui/Badge';
import { cn } from '@/app/utils/cn';
import { adminRowActionClass } from '../../components/AdminRowActions';
import { adminCheckboxClass } from '../../components/admin-field-classes';
import {
  adminEyebrowClass,
  adminInsetClass,
  adminLedgerClass,
  adminTextLinkClass,
} from '../../components/admin-ui';
import { formatRideDay } from '@/app/utils/format';
import {
  PlusIcon,
  TrashIcon,
  SparklesIcon,
  CalendarDaysIcon,
  MapPinIcon,
  ClockIcon,
  CheckCircleIcon,
} from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import { adminInputClass, adminLabelClass, adminTextareaClass } from '../../components/AdminFields';
import { Select } from '@/app/components/ui/Select';

function getNextSaturdayIso(): string {
  const now = new Date();
  const currentDay = now.getDay();
  const daysUntilSaturday = (6 - currentDay + 7) % 7;
  const sat = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + (daysUntilSaturday === 0 ? 7 : daysUntilSaturday)
  );
  const y = sat.getFullYear();
  const m = String(sat.getMonth() + 1).padStart(2, '0');
  const d = String(sat.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** "3 réponses déjà reçues", for the warning about an open poll of the same weekend. */
function answersLabel(polls: ReplacedPoll[]): string {
  const n = polls.reduce((sum, p) => sum + p.answers, 0);
  if (n === 0) return 'aucune réponse reçue';
  return n > 1 ? `${n} réponses déjà reçues` : '1 réponse déjà reçue';
}

function NewWeekendPollForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const urlDate = searchParams.get('date');
  const urlPrefill = searchParams.get('prefill') === '1' || searchParams.get('prefill') === 'true';

  const defaultSat = urlDate || getNextSaturdayIso();
  const [weekendIsoDate, setWeekendIsoDate] = useState(defaultSat);
  const [title, setTitle] = useState(weekendPollTitle(defaultSat));
  const [description, setDescription] = useState(
    'Indiquez vos disponibilités et votre groupe de niveau pour les sorties de ce week-end.'
  );
  const [status, setStatus] = useState<'active' | 'draft' | 'closed'>('active');
  const [customQuestions, setCustomQuestions] = useState<PollCustomQuestion[]>([]);

  // Saturday Sortie Detection State
  const [sortieInfo, setSortieInfo] = useState<SaturdaySortieInfo | null>(null);
  const [isLoadingSortie, setIsLoadingSortie] = useState(false);
  const [hasAppliedInfo, setHasAppliedInfo] = useState(false);

  // Open polls of the same weekend, which this one would close.
  const [openPolls, setOpenPolls] = useState<{ weekendIsoDate: string; polls: ReplacedPoll[] }>({
    weekendIsoDate: '',
    polls: [],
  });


  // Apply Saturday Sortie details to the form
  const applySortieInfo = (info: SaturdaySortieInfo, showToast = true) => {
    setTitle(info.suggestedTitle);
    setDescription(info.suggestedDescription);
    // No distance question: members pick a group, and the group decides the route.

    setHasAppliedInfo(true);
    if (showToast) {
      toast.success(
        'Informations de la sortie du samedi appliquées (lieu et départs) !'
      );
    }
  };

  // Fetch Saturday sortie info whenever target weekend date changes
  useEffect(() => {
    let isCancelled = false;

    async function fetchSortie() {
      setIsLoadingSortie(true);
      try {
        const info = await getSaturdaySortieInfoAction(weekendIsoDate);
        if (!isCancelled) {
          setSortieInfo(info);

          // If auto-prefill requested via URL param on first load
          if (urlPrefill && info.found && !hasAppliedInfo) {
            applySortieInfo(info, false);
          }
        }
      } catch (err) {
        console.error('Failed to load Saturday sortie info:', err);
      } finally {
        if (!isCancelled) {
          setIsLoadingSortie(false);
        }
      }
    }

    fetchSortie();

    return () => {
      isCancelled = true;
    };
  }, [weekendIsoDate]);

  // Creating an active poll closes the open poll of the same weekend: say so before it happens.
  useEffect(() => {
    let isCancelled = false;
    if (!weekendIsoDate) return;
    getPollsReplacedAction(weekendIsoDate)
      .then((polls) => {
        if (!isCancelled) setOpenPolls({ weekendIsoDate, polls });
      })
      .catch((err) => console.error('Failed to look for an open poll of this weekend:', err));
    return () => {
      isCancelled = true;
    };
  }, [weekendIsoDate]);

  const replaced = openPolls.weekendIsoDate === weekendIsoDate ? openPolls.polls : [];
  const willReplace = status === 'active' && replaced.length > 0;

  // Add a new blank custom question
  const handleAddQuestion = () => {
    const newQ: PollCustomQuestion = {
      id: `q-${Date.now()}`,
      title: 'Option / Préférence supplémentaire',
      options: ['Option 1', 'Option 2'],
      allowMultiple: false,
    };
    setCustomQuestions((prev) => [...prev, newQ]);
  };

  const handleUpdateQuestionTitle = (qId: string, val: string) => {
    setCustomQuestions((prev) =>
      prev.map((q) => (q.id === qId ? { ...q, title: val } : q))
    );
  };

  const handleToggleMultiple = (qId: string) => {
    setCustomQuestions((prev) =>
      prev.map((q) => (q.id === qId ? { ...q, allowMultiple: !q.allowMultiple } : q))
    );
  };

  const handleAddOption = (qId: string) => {
    setCustomQuestions((prev) =>
      prev.map((q) =>
        q.id === qId ? { ...q, options: [...q.options, `Option ${q.options.length + 1}`] } : q
      )
    );
  };

  const handleUpdateOption = (qId: string, optIndex: number, val: string) => {
    setCustomQuestions((prev) =>
      prev.map((q) => {
        if (q.id !== qId) return q;
        const opts = [...q.options];
        opts[optIndex] = val;
        return { ...q, options: opts };
      })
    );
  };

  const handleDeleteOption = (qId: string, optIndex: number) => {
    setCustomQuestions((prev) =>
      prev.map((q) => {
        if (q.id !== qId) return q;
        return { ...q, options: q.options.filter((_, i) => i !== optIndex) };
      })
    );
  };

  const handleDeleteQuestion = (qId: string) => {
    setCustomQuestions((prev) => prev.filter((q) => q.id !== qId));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    startTransition(async () => {
      try {
        // Asked again now: members may have answered since the page was opened.
        const open = status === 'active' ? await getPollsReplacedAction(weekendIsoDate) : [];
        setOpenPolls({ weekendIsoDate, polls: open });
        if (
          open.length > 0 &&
          !window.confirm(
            `Un sondage est déjà ouvert pour ce week-end (${answersLabel(open)}). Le nouveau sondage le clôturera et les membres devront répondre à nouveau. Continuer ?`
          )
        ) {
          return;
        }

        const res = await createWeekendPollAction({
          title,
          weekendIsoDate,
          description: description.trim() || undefined,
          status,
          customQuestions: customQuestions.length > 0 ? customQuestions : undefined,
        });

        if (res.success) {
          toast.success('Sondage créé avec succès !');
          router.push('/admin/sondages');
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        toast.error(`Erreur : ${msg}`);
      }
    });
  };

  const distancesLabel = sortieInfo?.distancesRaw
    ? sortieInfo.distancesRaw.toLowerCase().includes('km')
      ? sortieInfo.distancesRaw
      : `${sortieInfo.distancesRaw} km`
    : 'Standard club';

  return (
    <div className="space-y-6 pb-16">
      <AdminPageHeader
        variant="compact"
        backHref="/admin/sondages"
        backLabel="Retour à la liste des sondages"
        title="Nouveau sondage du week-end"
      />

      {/* Dashboard split: the poll form on the left, the Saturday ride from the calendar beside it
          (first on phones, so its autofill comes before the fields). */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <AdminSection
          tone="card"
          title="Sortie du samedi"
          description="Parcours programmés au calendrier pour ce week-end."
          aside={
            hasAppliedInfo ? (
              <Badge variant="success" size="sm" icon={CheckCircleIcon}>
                Infos appliquées
              </Badge>
            ) : undefined
          }
          className="lg:order-last lg:col-span-4"
        >
          {isLoadingSortie ? (
            <p className="flex items-center gap-2.5 text-xs text-ink-3 dark:text-snow-3" role="status">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand border-t-transparent" aria-hidden="true" />
              <span>Recherche de la sortie du samedi au calendrier…</span>
            </p>
          ) : sortieInfo && sortieInfo.found ? (
            <div className="space-y-4">
              <dl className={adminLedgerClass}>
                <div className="flex items-start gap-2.5 py-2.5 text-xs first:pt-0">
                  <MapPinIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
                  <div className="min-w-0">
                    <dt className={adminEyebrowClass}>Lieu &amp; RDV</dt>
                    <dd className="truncate font-bold text-ink dark:text-snow">{sortieInfo.location}</dd>
                    {sortieInfo.address && <dd className="truncate text-ink-3 dark:text-snow-3">{sortieInfo.address}</dd>}
                  </div>
                </div>
                <div className="flex items-start gap-2.5 py-2.5 text-xs">
                  <ClockIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
                  <div className="min-w-0">
                    <dt className={adminEyebrowClass}>Départ</dt>
                    <dd className="font-bold tabular-nums text-ink dark:text-snow">{sortieInfo.departure}</dd>
                    <dd className="text-ink-3 dark:text-snow-3">{sortieInfo.formattedDate}</dd>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 py-2.5 text-xs">
                  <CalendarDaysIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
                  <div className="min-w-0">
                    <dt className={adminEyebrowClass}>Distances prévues</dt>
                    <dd className="font-bold tabular-nums text-brand-strong dark:text-brand-soft">{distancesLabel}</dd>
                    <dd className="text-ink-3 dark:text-snow-3">
                      {sortieInfo.distanceOptions.length} option{sortieInfo.distanceOptions.length > 1 ? 's' : ''} de distance
                    </dd>
                  </div>
                </div>
              </dl>

              {sortieInfo.remarks && (
                <p className="rounded-md border border-ambre/30 bg-ambre/10 px-3 py-2 text-xs text-ambre-ink dark:text-ambre">
                  <strong className="font-semibold">Note au calendrier :</strong> {sortieInfo.remarks}
                </p>
              )}

              <p className="text-xs text-ink-3 dark:text-snow-3">
                Options ajoutées au sondage :{' '}
                <span className="font-semibold tabular-nums text-ink-2 dark:text-snow-2">
                  {sortieInfo.distanceOptions.join(' • ')}
                </span>
              </p>

              <button
                type="button"
                onClick={() => applySortieInfo(sortieInfo)}
                className={cn(buttonVariants({ variant: 'admin-secondary', size: 'sm' }), 'h-auto w-full whitespace-normal py-2')}
              >
                <SparklesIcon className="h-4 w-4 text-brand" aria-hidden="true" />
                <span>Utiliser les infos de la sortie du samedi</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3 text-xs text-ink-2 dark:text-snow-2">
              <p>
                Aucune sortie spécifique enregistrée au calendrier pour le{' '}
                <strong className="tabular-nums">{formatRideDay(weekendIsoDate)}</strong>.
              </p>

              {sortieInfo?.nextAvailableSaturdayIso && (
                <button
                  type="button"
                  onClick={() => {
                    const nextDate = sortieInfo.nextAvailableSaturdayIso!;
                    setWeekendIsoDate(nextDate);
                    setTitle(weekendPollTitle(nextDate));
                    setHasAppliedInfo(false);
                  }}
                  className={cn(buttonVariants({ variant: 'admin-secondary', size: 'sm' }), 'h-auto w-full whitespace-normal py-2')}
                >
                  <span>Sélectionner la prochaine sortie programmée ({sortieInfo.nextAvailableSaturdayIso})</span>
                </button>
              )}
            </div>
          )}
        </AdminSection>

        <form onSubmit={handleSubmit} className="space-y-6 lg:col-span-8">
          <AdminSection tone="band" title="Informations générales">
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="poll-weekend-date" className={adminLabelClass}>
                    Date cible du week-end (samedi) *
                  </label>
                  <input
                    id="poll-weekend-date"
                    type="date"
                    required
                    value={weekendIsoDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setWeekendIsoDate(val);
                      setTitle(weekendPollTitle(val));
                      setHasAppliedInfo(false);
                    }}
                    className={adminInputClass}
                  />
                </div>

                <div>
                  <label htmlFor="poll-status" className={adminLabelClass}>
                    Statut initial du sondage *
                  </label>
                  <Select
                    id="poll-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'active' | 'draft' | 'closed')}
                    className={adminInputClass}
                  >
                    <option value="active">Actif (Ouvert aux réponses immédiatement)</option>
                    <option value="draft">Brouillon (Non visible)</option>
                    <option value="closed">Clôturé</option>
                  </Select>
                </div>
              </div>

              {willReplace && (
                <div
                  role="status"
                  className="rounded-md border border-ambre/40 bg-ambre/10 px-4 py-3 text-xs text-ink dark:text-snow"
                >
                  <p className="font-bold">Un sondage est déjà ouvert pour ce week-end ({answersLabel(replaced)}).</p>
                  <p className="mt-1">
                    Le créer clôturera l’ancien et les membres devront répondre à nouveau. Pour changer un texte ou une
                    question,{' '}
                    <Link href={`/admin/sondages/${replaced[0].id}`} className={adminTextLinkClass}>
                      modifiez plutôt le sondage ouvert
                    </Link>
                    .
                  </p>
                </div>
              )}

              <div>
                <label htmlFor="poll-title" className={adminLabelClass}>
                  Titre du sondage *
                </label>
                <input
                  id="poll-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className={adminInputClass}
                />
              </div>

              <div>
                <label htmlFor="poll-description" className={adminLabelClass}>
                  Description / Consignes pour le peloton
                </label>
                <textarea
                  id="poll-description"
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className={adminTextareaClass}
                />
              </div>
            </div>
          </AdminSection>

          <AdminSection
            tone="card"
            title="Questions QCM (facultatif)"
            description="Options de distance du samedi ou autres questions."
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
              <p className="text-xs text-ink-3 dark:text-snow-3">
                Aucune question supplémentaire : le sondage demandera le jour (samedi / dimanche) et le groupe (
                <GroupList />
                ).
                {sortieInfo?.found && (
                  <>
                    {' '}
                    <button
                      type="button"
                      onClick={() => applySortieInfo(sortieInfo)}
                      className="cursor-pointer font-semibold text-brand-strong hover:underline dark:text-brand-soft"
                    >
                      Insérer la question de distance du samedi
                    </button>
                  </>
                )}
              </p>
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
                      id={`poll-question-title-${q.id}`}
                      type="text"
                      aria-label={`Intitulé de la question #${qIndex + 1}`}
                      value={q.title}
                      onChange={(e) => handleUpdateQuestionTitle(q.id, e.target.value)}
                      placeholder="Intitulé de la question…"
                      className={adminInputClass}
                    />

                    {/* Options */}
                    <div className="space-y-2">
                      <span className={cn(adminEyebrowClass, 'block')}>Options de réponse</span>
                      {q.options.map((opt, optIdx) => (
                        <div key={optIdx} className="flex items-center gap-2">
                          <input
                            id={`poll-question-${q.id}-opt-${optIdx}`}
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
                          htmlFor={`poll-question-${q.id}-multiple`}
                          className="flex cursor-pointer items-center gap-2 text-xs text-ink-2 dark:text-snow-2"
                        >
                          <input
                            id={`poll-question-${q.id}-multiple`}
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
            cancelHref="/admin/sondages"
            submitLabel="Créer et publier le sondage"
            submittingLabel="Création en cours…"
            isSubmitting={isPending}
          />
        </form>
      </div>
    </div>
  );
}

export default function NewWeekendPollPage() {
  return (
    <Suspense
      fallback={
        <div className="p-12 text-center text-xs text-ink-3 dark:text-snow-3">
          Chargement du formulaire de sondage…
        </div>
      }
    >
      <NewWeekendPollForm />
    </Suspense>
  );
}
