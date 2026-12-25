'use client';

import React, { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { CheckCircleIcon, ChevronDownIcon } from '@heroicons/react/24/outline';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import type { WeekendPoll, PollResponse, PollSlot } from '@/app/types';
import { submitWeekendPollResponseAction as serverSubmitWeekendPollResponseAction, deleteWeekendPollResponseAction as serverDeleteWeekendPollResponseAction } from '@/app/actions';
import {
  POLL_GROUP_OPTIONS,
  responseSlots,
  responseGroupKey,
  pollGroupName,
  slotIsoDate,
  slotsLabel,
  type PollSlotInfo,
} from '@/app/lib/poll-slots';
import RideOutfitGuide from '@/app/components/outfit/RideOutfitGuide';
import ChoiceCard from './ChoiceCard';
import { plural, questionHeadingClass } from './poll-ui';
import { viaPractice } from '@/app/lib/brevet/gate';

// The practice of « Le Brevet » answers these itself (docs/brevet.md).
const submitWeekendPollResponseAction = viaPractice('submitWeekendPollResponseAction', () => serverSubmitWeekendPollResponseAction);
const deleteWeekendPollResponseAction = viaPractice('deleteWeekendPollResponseAction', () => serverDeleteWeekendPollResponseAction);

/** Last group picked on this device, preselected on the next poll ("choix conservé"). */
const REMEMBERED_GROUP_KEY = 'blanmont:sondage-group';

/** Questions auto-added before 2026-11 to pick a Saturday distance: the group now decides it. */
const isDistanceQuestion = (id: string): boolean => id.startsWith('q-distance-');

type SaveStatus = 'idle' | 'saving' | 'saved' | 'need-group' | 'error';

/**
 * Quick vote: every tick saves at once (no submit button); unticking every slot withdraws the answer.
 */
export default function QuickVoteCard({
  poll,
  user,
  myResponse,
  responses,
  slotOptions,
}: {
  poll: WeekendPoll;
  user: { id: string; name: string; avatarUrl?: string };
  myResponse: PollResponse | null;
  responses: PollResponse[];
  /** Slots the club rides this weekend (seasonal schedule). */
  slotOptions: readonly PollSlotInfo[];
}): React.ReactElement {
  const { label } = useGroupLabels();
  const [, startTransition] = useTransition();
  const initialSlots = myResponse ? responseSlots(myResponse) : [];
  const [slots, setSlots] = useState<PollSlot[]>(initialSlots);
  const [absent, setAbsent] = useState(Boolean(myResponse) && initialSlots.length === 0);
  const [groupKey, setGroupKey] = useState<string | null>(() => {
    if (myResponse) return responseGroupKey(myResponse);
    // Only rendered client-side (auth resolves in the browser), so localStorage is safe here.
    return typeof window === 'undefined' ? null : window.localStorage.getItem(REMEMBERED_GROUP_KEY);
  });
  const [comment, setComment] = useState(myResponse?.comment ?? '');
  const [customAnswers, setCustomAnswers] = useState<Record<string, string | string[]>>(
    myResponse?.customAnswers ?? {}
  );
  const [hasAnswer, setHasAnswer] = useState(Boolean(myResponse));
  const [status, setStatus] = useState<SaveStatus>(myResponse ? 'saved' : 'idle');
  const isClosed = poll.status === 'closed';
  const questions = (poll.customQuestions ?? []).filter((q) => !isDistanceQuestion(q.id));

  // Live count per option among riders (absents excluded).
  const optionCount = (key: string): number =>
    responses.filter((r) => responseSlots(r).length > 0 && responseGroupKey(r) === key).length;

  const save = (next: {
    slots: PollSlot[];
    absent: boolean;
    groupKey: string | null;
    comment: string;
    customAnswers: Record<string, string | string[]>;
  }): void => {
    const option = POLL_GROUP_OPTIONS.find((o) => o.key === next.groupKey);
    if (!next.absent && next.slots.length === 0) {
      if (!hasAnswer) return setStatus('idle');
      setStatus('saving');
      startTransition(async () => {
        try {
          await deleteWeekendPollResponseAction(poll.id, user.id);
          setHasAnswer(false);
          setStatus('idle');
        } catch {
          setStatus('error');
          toast.error('Erreur lors du retrait de la réponse.');
        }
      });
      return;
    }
    if (!next.absent && !option) return setStatus('need-group');

    setStatus('saving');
    startTransition(async () => {
      try {
        await submitWeekendPollResponseAction({
          pollId: poll.id,
          memberId: user.id,
          memberName: user.name,
          memberPhotoUrl: user.avatarUrl,
          slots: next.absent ? [] : next.slots,
          groupChoice: option?.group,
          groupVariant: option?.variant,
          customAnswers: next.customAnswers,
          comment: next.comment,
        });
        setHasAnswer(true);
        setStatus('saved');
      } catch (err: unknown) {
        setStatus('error');
        toast.error(`Erreur : ${err instanceof Error ? err.message : String(err)}`);
      }
    });
  };

  const current = { slots, absent, groupKey, comment, customAnswers };

  const toggleSlot = (id: PollSlot): void => {
    const nextSlots = slots.includes(id) ? slots.filter((s) => s !== id) : [...slots, id];
    setSlots(nextSlots);
    setAbsent(false);
    save({ ...current, slots: nextSlots, absent: false });
  };

  const toggleAbsent = (): void => {
    const nextAbsent = !absent;
    setAbsent(nextAbsent);
    setSlots([]);
    save({ ...current, slots: [], absent: nextAbsent });
  };

  const pickGroup = (key: string): void => {
    setGroupKey(key);
    window.localStorage.setItem(REMEMBERED_GROUP_KEY, key);
    save({ ...current, groupKey: key });
  };

  const answerQuestion = (id: string, option: string, multiple?: boolean): void => {
    const prev = customAnswers[id];
    const value = multiple
      ? Array.isArray(prev) && prev.includes(option)
        ? prev.filter((o) => o !== option)
        : [...(Array.isArray(prev) ? prev : []), option]
      : option;
    const next = { ...customAnswers, [id]: value };
    setCustomAnswers(next);
    save({ ...current, customAnswers: next });
  };

  const statusLine: Record<SaveStatus, { text: string; tone: string }> = {
    idle: {
      text: 'Cochez vos créneaux : votre réponse s’enregistre toute seule.',
      tone: 'text-ink-3 dark:text-snow-3',
    },
    saving: { text: 'Enregistrement…', tone: 'text-ink-3 dark:text-snow-3' },
    saved: {
      text: absent
        ? 'Absence enregistrée · modifiable à tout moment'
        : `${slotsLabel(slots)} enregistré · modifiable à tout moment`,
      tone: 'text-vert-strong dark:text-vert-vif',
    },
    'need-group': {
      text: 'Choisissez votre groupe pour enregistrer.',
      tone: 'text-brand dark:text-brand-soft',
    },
    error: {
      text: 'Échec de l’enregistrement, réessayez.',
      tone: 'text-brand dark:text-brand-soft',
    },
  };

  // Printed inside the page cartouche (SheetHeader), which carries the title and the card chrome.
  return (
    <section aria-label={`Réponse de ${user.name}`} className="flex flex-col gap-3 sm:gap-4">
      {isClosed && (
        <p className="rounded-sm border border-line bg-paper-2 px-3 py-2 text-sm text-ink-2 dark:border-night-line dark:bg-night-3 dark:text-snow-2">
          Les votes sont clôturés. Rendez-vous au départ selon les groupes ci-dessous.
        </p>
      )}

      <fieldset disabled={isClosed} className="flex flex-col gap-2 sm:gap-3">
        <legend className="contents">
          <span className={questionHeadingClass}>Quand roulez-vous ?</span>
        </legend>
        <p className="text-sm text-ink-3 dark:text-snow-3">
          Plusieurs créneaux possibles, ou « Absent » uniquement.
        </p>
        <p
          role="status"
          aria-live="polite"
          className={`flex items-center gap-2 text-sm ${statusLine[status].tone}`}
        >
          {status === 'saved' && <CheckCircleIcon className="size-6 shrink-0" aria-hidden="true" />}
          <span>{statusLine[status].text}</span>
        </p>
        <div className="grid grid-cols-2 gap-2 sm:gap-3">
          {slotOptions.map((slot) => (
            <ChoiceCard
              key={slot.id}
              type="checkbox"
              name="slots"
              checked={slots.includes(slot.id)}
              onChange={() => toggleSlot(slot.id)}
              title={slot.label}
              detail={slot.departure}
            />
          ))}
          <ChoiceCard
            type="checkbox"
            name="absent"
            checked={absent}
            onChange={toggleAbsent}
            title="Absent ce week-end"
            detail="Aucun créneau sélectionné"
          />
        </div>
      </fieldset>

      {/* What to wear for each slot picked: folded lines, opened on demand (outside the fieldset, so a closed poll keeps the checklist usable). */}
      {!absent && slots.length > 0 && (
        <div className="flex flex-col gap-2">
          {slotOptions
            .filter((slot) => slots.includes(slot.id))
            .map((slot) => (
              <RideOutfitGuide
                key={slot.id}
                isoDate={slotIsoDate(poll.weekendIsoDate, slot.id)}
                departure={slot.departure}
                heading="Tenue"
                subheading={slot.label}
              />
            ))}
        </div>
      )}

      <fieldset disabled={isClosed} className="flex flex-col gap-2 sm:gap-3">
        <legend className="contents">
          <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <span className={`shrink-0 ${questionHeadingClass}`}>Avec quel groupe ?</span>
            <span className="text-xs text-ink-3 dark:text-snow-3">
              Choix conservé pour la prochaine fois
            </span>
          </span>
        </legend>
        <p className="text-sm text-ink-3 dark:text-snow-3">
          Pas de distance à choisir : elle dépend de votre groupe.
        </p>
        <div className="grid grid-cols-2 gap-2 sm:gap-3">
          {POLL_GROUP_OPTIONS.map((opt) => {
            const count = optionCount(opt.key);
            const name = pollGroupName(
              { groupChoice: opt.group, groupVariant: opt.variant },
              label
            );
            return (
              <ChoiceCard
                key={opt.key}
                type="radio"
                name="group"
                checked={groupKey === opt.key}
                onChange={() => pickGroup(opt.key)}
                title={count > 0 ? `${name} · ${count} membre${plural(count)}` : name}
                detail={opt.detail.replace('{GR1}', label('A'))}
              />
            );
          })}
        </div>
      </fieldset>

      {questions.map((q) => (
        <fieldset key={q.id} disabled={isClosed} className="flex flex-col gap-2 sm:gap-3">
          <legend className="contents">
            <span className={questionHeadingClass}>{q.title}</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {q.options.map((opt) => {
              const ans = customAnswers[q.id];
              const checked = Array.isArray(ans) ? ans.includes(opt) : ans === opt;
              return (
                <label
                  key={opt}
                  className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-md border px-3 text-sm ${
                    checked
                      ? 'border-brand bg-brand-tint text-ink dark:bg-brand/15 dark:text-snow'
                      : 'border-line bg-white text-ink dark:border-night-line dark:bg-night-2 dark:text-snow'
                  }`}
                >
                  <input
                    type={q.allowMultiple ? 'checkbox' : 'radio'}
                    name={q.id}
                    checked={checked}
                    onChange={() => answerQuestion(q.id, opt, q.allowMultiple)}
                    className="size-4 accent-brand"
                  />
                  {opt}
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}

      <details className="group">
        <summary className="-my-2 flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
          <span className="text-sm font-semibold text-ink dark:text-snow">
            Ajouter une remarque
          </span>
          <span className="flex items-center gap-2 text-xs text-ink-3 dark:text-snow-3">
            {comment.trim() ? 'Remarque ajoutée' : 'Facultatif'}
            <ChevronDownIcon
              className="size-6 transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </span>
        </summary>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          onBlur={() => {
            if (comment.trim() !== (myResponse?.comment ?? '').trim()) save(current);
          }}
          disabled={isClosed}
          maxLength={500}
          rows={2}
          aria-label="Remarque"
          placeholder="Ex. : je pars plus tôt, je cherche un covoiturage…"
          className="mt-2 w-full rounded-md border border-line bg-white p-3 text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none dark:border-night-line dark:bg-night-3 dark:text-snow"
        />
      </details>
    </section>
  );
}
