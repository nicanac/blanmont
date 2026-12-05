'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { PHOTO_WIDTH } from '@/app/lib/cloudinary-url';
import { MemberAvatar } from '@/app/components/ui/MemberAvatar';
import { toast } from 'sonner';
import {
  ArrowRightIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ShareIcon,
} from '@heroicons/react/24/outline';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import { useAuth } from '@/app/context/AuthContext';
import { RoadSwatch } from '@/app/components/carte/RoadSwatch';
import { SheetHeader } from '@/app/components/carte/SheetHeader';
import { buttonVariants } from '@/app/components/ui/Button';
import { buildPollShareMessage, type WeekendTrace } from '@/app/lib/poll-share';
import { humanizePollTitle } from '@/app/lib/pollTitle';
import { traceForGroup, traceKey } from '@/app/lib/poll-traces';
import WeekendTraces, { TraceGpxLink } from './WeekendTraces';
import SlotGroupHeatGrid from './SlotGroupHeatGrid';
import type { CyclingGroup } from '@/app/constants/cycling';
import type { WeekendPoll, PollResponse, Member, PollSlot } from '@/app/types';
import { submitWeekendPollResponseAction, deleteWeekendPollResponseAction } from '@/app/actions';
import {
  POLL_GROUP_OPTIONS,
  offeredPollSlots,
  responseSlots,
  responseGroupKey,
  pollGroupName,
  slotIsoDate,
  slotsLabel,
  slotsShortLabel,
  tallySlots,
  type PollSlotInfo,
} from '@/app/lib/poll-slots';
import { Select } from '@/app/components/ui/Select';
import RideOutfitGuide from '@/app/components/outfit/RideOutfitGuide';

interface WeekendPollViewProps {
  poll: WeekendPoll | null;
  responses: PollResponse[];
  members: Member[];
  /** GPS traces the calendar lists for the poll's weekend (with their resolved map, if any). */
  traces?: WeekendTrace[];
}

/** Last group picked on this device, preselected on the next poll ("choix conservé"). */
const REMEMBERED_GROUP_KEY = 'blanmont:sondage-group';

/** Questions auto-added before 2026-11 to pick a Saturday distance: the group now decides it. */
const isDistanceQuestion = (id: string): boolean => id.startsWith('q-distance-');

const plural = (n: number): string => (n > 1 ? 's' : '');

const SHEET_TITLE = 'Votre week-end à vélo';
const SHEET_NAME = 'Sondage du week-end';
/** One heading style for every question of the poll (slots, group, club questions). */
const questionHeadingClass =
  'block font-semiwide text-lg font-extrabold uppercase leading-tight text-ink sm:text-xl dark:text-snow';
const ctaClass =
  'inline-flex min-h-[44px] items-center gap-2 rounded-sm bg-brand px-6 py-2.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-white shadow-2xs transition-colors hover:bg-brand-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';

type SaveStatus = 'idle' | 'saving' | 'saved' | 'need-group' | 'error';

/** Selectable card shared by the slot checkboxes and the group radios. */
function ChoiceCard({
  type,
  name,
  checked,
  onChange,
  title,
  detail,
}: {
  type: 'checkbox' | 'radio';
  name: string;
  checked: boolean;
  onChange: () => void;
  title: string;
  detail: string;
}): React.ReactElement {
  return (
    <label
      className={`flex min-h-[44px] cursor-pointer flex-col gap-1 rounded-md border p-2.5 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand has-disabled:cursor-not-allowed has-disabled:opacity-60 sm:p-3 ${
        checked
          ? 'border-brand bg-brand-tint dark:border-brand-soft dark:bg-brand/15'
          : 'border-line bg-white hover:border-line-strong dark:border-night-line dark:bg-night-2 dark:hover:border-snow-3'
      }`}
    >
      <span className="flex items-center gap-2.5">
        <input
          type={type}
          name={name}
          checked={checked}
          onChange={onChange}
          className="size-[18px] shrink-0 cursor-pointer accent-brand focus-visible:outline-none"
        />
        <span className="text-sm leading-snug text-ink dark:text-snow">{title}</span>
      </span>
      <span className="text-xs leading-snug text-ink-3 sm:text-sm dark:text-snow-3">{detail}</span>
    </label>
  );
}

/** Figma 23:2597: previews the live poll summary and opens WhatsApp with it (the user picks the group). */
function ShareGroupCard({ message }: { message: string }): React.ReactElement {
  return (
    <section
      aria-labelledby="sondage-partage"
      className="mt-6 flex flex-col items-start gap-4 rounded-md border border-line bg-white p-5 sm:p-8 dark:border-night-line dark:bg-night-2"
    >
      <h2 id="sondage-partage" className="text-lg font-bold leading-[1.3] text-ink dark:text-snow">
        Prévenir le groupe
      </h2>
      <p className="text-sm text-ink-3 dark:text-snow-3">
        Un message, un lien : chacun vote directement dans le sondage.
      </p>
      <p className="w-full whitespace-pre-line break-words rounded-md border border-line bg-paper p-4 text-base leading-[1.6] text-ink-2 dark:border-night-line dark:bg-night-3 dark:text-snow-2">
        {/* WhatsApp renders *bold*; the preview shows the plain text. */}
        {message.replaceAll('*', '')}
      </p>
      <a
        // Not wa.me: its redirect turns 4-byte emoji (🚴, 📅…) into �.
        href={`https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonVariants({ variant: 'outline' })}
      >
        <ShareIcon className="size-4 shrink-0" aria-hidden="true" />
        Partager sur WhatsApp
      </a>
      <p className="text-xs leading-[1.4] text-ink-3 dark:text-snow-3">
        Ouvre WhatsApp avec le message et le lien du sondage.
      </p>
    </section>
  );
}

/**
 * Quick vote: every tick saves at once (no submit button); unticking every slot withdraws the answer.
 */
function QuickVoteCard({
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
          <span className="flex items-center justify-between gap-4">
            <span className={`shrink-0 ${questionHeadingClass}`}>Avec quel groupe ?</span>
            <span className="text-right text-xs text-ink-3 dark:text-snow-3">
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

export default function WeekendPollView({
  poll,
  responses,
  members: _members,
  traces = [],
}: WeekendPollViewProps): React.ReactElement {
  const { label, fullName, compare, key: groupOf } = useGroupLabels();
  const { user, isAuthenticated } = useAuth();
  const [filterGroup, setFilterGroup] = useState<string>('all');
  const [filterSlot, setFilterSlot] = useState<string>('all');
  /** Participant card opened to its full detail (one at a time). */
  const [openResponseId, setOpenResponseId] = useState<string | null>(null);

  if (!poll) {
    return (
      <SheetHeader
        sheet={SHEET_NAME}
        title={SHEET_TITLE}
        description="Aucun sondage actif pour le moment. Le prochain sondage des sorties du week-end sera ouvert par les capitaines de route."
        actions={
          <Link href="/calendrier" className={ctaClass}>
            <span>Consulter le calendrier des sorties</span>
            <ArrowRightIcon className="size-4" aria-hidden="true" />
          </Link>
        }
      />
    );
  }

  const myResponse = user ? (responses.find((r) => r.memberId === user.id) ?? null) : null;
  const tally = tallySlots(responses);
  const riders = responses.filter((r) => responseSlots(r).length > 0);

  // One row per group choice of the form (GR2+ and GR2− apart), named the way the form names them.
  // A GR2 answer saved before the split has no variant: it gets its own row while any exists.
  const groupRows: { key: string; group: CyclingGroup; name: string }[] = POLL_GROUP_OPTIONS.map(
    (o) => ({
      key: o.key,
      group: o.group.replace('Groupe ', '') as CyclingGroup,
      name: pollGroupName({ groupChoice: o.group, groupVariant: o.variant }, label),
    })
  );
  const rowKeyOf = (r: PollResponse): string | null =>
    responseGroupKey(r) ?? (r.groupChoice === 'Groupe B' ? 'B' : null);
  if (riders.some((r) => rowKeyOf(r) === 'B')) {
    groupRows.splice(
      groupRows.findIndex((g) => g.key === 'B+'),
      0,
      { key: 'B', group: 'B', name: label('Groupe B') }
    );
  }
  const groupCounts: Record<string, number> = Object.fromEntries(groupRows.map((g) => [g.key, 0]));
  riders.forEach((r) => {
    const key = rowKeyOf(r);
    if (key && groupCounts[key] !== undefined) groupCounts[key]++;
  });

  const filteredResponses = responses.filter((r) => {
    if (filterGroup !== 'all' && rowKeyOf(r) !== filterGroup) return false;
    const slots = responseSlots(r);
    if (filterSlot === 'absent') return slots.length === 0;
    if (filterSlot !== 'all') return slots.includes(filterSlot as PollSlot);
    return true;
  });

  // Participants per cycling group (GR2+ and GR2− share GR2's heading), then riders with no group, then absents.
  const byName = (a: PollResponse, b: PollResponse): number =>
    a.memberName.localeCompare(b.memberName, 'fr', { sensitivity: 'base' });
  const byGroup = new Map<string, PollResponse[]>();
  const ungrouped: PollResponse[] = [];
  const absents: PollResponse[] = [];
  filteredResponses.forEach((r) => {
    if (responseSlots(r).length === 0) return void absents.push(r);
    if (!r.groupChoice || r.groupChoice === 'Autre') return void ungrouped.push(r);
    const key = groupOf(r.groupChoice);
    byGroup.set(key, [...(byGroup.get(key) ?? []), r]);
  });
  const sections = [
    ...[...byGroup].sort(([a], [b]) => compare(a, b)).map(([key, members]) => ({ id: `g-${key}`, title: fullName(key), members })),
    { id: 'none', title: 'Sans groupe', members: ungrouped },
    { id: 'absent', title: 'Absents', members: absents },
  ]
    .filter((sec) => sec.members.length > 0)
    .map((sec) => ({ ...sec, members: [...sec.members].sort(byName) }));

  const participantCard = (res: PollResponse): React.ReactElement => {
    const slots = responseSlots(res);
    const isAbsentRow = slots.length === 0;
    const open = openResponseId === res.id;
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
        key={res.id}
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
          onClick={() => setOpenResponseId(open ? null : res.id)}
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
  };

  // Live tally printed as the cartouche legend (SheetHeader rule: key facts in the legend, not metric tiles).
  const slotOptions = offeredPollSlots(poll.weekendIsoDate, tally.bySlot);
  const legend = [
    ...slotOptions.map((s) => ({
      term: s.label,
      value: `${tally.bySlot[s.id]} membre${plural(tally.bySlot[s.id])}`,
      hint: s.departure,
    })),
    { term: 'Absents', value: `${tally.absent} membre${plural(tally.absent)}` },
  ];
  const signedIn = isAuthenticated && user;

  // A trace labelled for a group ("GR1", "GR2− · 85 km") puts its GPX link in that group's row;
  // the others (unlabelled, or a label no group carries) keep their button under the map.
  // Without its own trace, GR2+ takes GR1's (same route) and GR2− takes GR2's.
  const rowName = (key: string): string | undefined => groupRows.find((g) => g.key === key)?.name;
  const groupTraces = Object.fromEntries(
    groupRows.map((g) => {
      const routeKey = POLL_GROUP_OPTIONS.find((o) => o.key === g.key)?.sameRouteAs;
      const routeName = routeKey ? rowName(routeKey) : undefined;
      return [g.key, traceForGroup(traces, [g.name], routeName ? { sameRouteAs: [routeName] } : {})];
    })
  );
  const linkedKeys = new Set(Object.values(groupTraces).flatMap((t) => (t ? [traceKey(t)] : [])));

  // Group breakdown printed in the cartouche legend column, under the slot tally.
  // One line per group on a shared grid: swatch, name, share bar, count, GPX link.
  const groupBreakdown = (
    <section aria-labelledby="sondage-groupes" className="space-y-3">
      <h2
        id="sondage-groupes"
        className="font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3"
      >
        Membres par groupe de niveau
      </h2>
      <ul className="grid grid-cols-[1.75rem_auto_minmax(2rem,1fr)_auto_auto] items-center gap-x-2.5">
        {groupRows.map(({ key, group, name }) => {
          const count = groupCounts[key];
          const percentage = riders.length > 0 ? (count / riders.length) * 100 : 0;
          const trace = groupTraces[key];
          return (
            <li
              key={key}
              className="col-span-full grid min-h-9 grid-cols-subgrid items-center pointer-coarse:min-h-11"
            >
              <RoadSwatch group={group} className="w-7" />
              <span className="font-semiwide text-xs font-extrabold text-ink dark:text-snow">
                {name}
              </span>
              <div className="relative h-1.5 w-full overflow-hidden rounded-xs border border-ink/40 bg-paper-2 dark:border-snow-3/40 dark:bg-night">
                <div
                  className="absolute inset-y-0 left-0 w-(--w) bg-ink transition-[width] duration-500 ease-(--ease-plot) dark:bg-snow-2"
                  style={{ '--w': `${percentage}%` } as React.CSSProperties}
                />
              </div>
              <span className="justify-self-end font-narrow text-xs font-extrabold tabular-nums text-ink dark:text-snow">
                {count}
                <span className="sr-only"> membre{plural(count)}</span>
              </span>
              <span className="justify-self-end">
                {trace && <TraceGpxLink trace={trace} groupName={name} />}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );

  // Participants: the cartouche's main footer, under the vote from lg and after the legend
  // (group breakdown with the GPX links) on phones, so the downloads stay above the long list.
  // Guests never get the names or photos (left out on the server too): a sign-in prompt instead.
  const participants = !signedIn ? (
    <p className="text-xs text-ink-3 dark:text-snow-3">
      La liste des participants est réservée aux membres connectés.
    </p>
  ) : (
      <div className="space-y-4">
        <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-night-line">
          <h2 className="font-semiwide text-sm font-extrabold uppercase tracking-tight tabular-nums text-ink dark:text-snow">
            Liste des participants ({filteredResponses.length})
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Select
              value={filterSlot}
              onChange={(e) => setFilterSlot(e.target.value)}
              className="min-h-[44px] cursor-pointer rounded-sm border border-line bg-paper px-3 py-1.5 font-narrow text-xs font-bold uppercase tracking-[0.04em] text-ink focus:outline-hidden dark:border-night-line dark:bg-night-3 dark:text-snow"
              aria-label="Filtrer par créneau"
            >
              <option value="all">Tous les créneaux</option>
              {slotOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
              <option value="absent">Absents</option>
            </Select>
            <Select
              value={filterGroup}
              onChange={(e) => setFilterGroup(e.target.value)}
              className="min-h-[44px] cursor-pointer rounded-sm border border-line bg-paper px-3 py-1.5 font-narrow text-xs font-bold uppercase tracking-[0.04em] text-ink focus:outline-hidden dark:border-night-line dark:bg-night-3 dark:text-snow"
              aria-label="Filtrer par groupe"
            >
              <option value="all">Tous les groupes</option>
              {groupRows.map((g) => (
                <option key={g.key} value={g.key}>
                  {g.name}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {filteredResponses.length === 0 ? (
          <p className="py-8 text-center text-xs italic text-ink-3 dark:text-snow-3">
            Aucune réponse correspondant aux filtres sélectionnés.
          </p>
        ) : (
          <ul
            tabIndex={0}
            aria-label="Liste des participants"
            className="max-h-[460px] space-y-4 overflow-y-auto pr-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            {sections.map(({ id, title, members }) => (
              <li key={id}>
                <div className="mb-2 flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-brand" aria-hidden="true" />
                  <h3
                    id={`sondage-participants-${id}`}
                    className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3"
                  >
                    {title} ({members.length})
                  </h3>
                </div>
                <ul
                  aria-labelledby={`sondage-participants-${id}`}
                  className="grid grid-cols-1 gap-2"
                >
                  {members.map(participantCard)}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </div>
  );

  return (
    <>
      <SheetHeader
        sheet={SHEET_NAME}
        title={SHEET_TITLE}
        description={humanizePollTitle(poll.title)}
        legend={legend}
        legendFooter={
          <>
            {groupBreakdown}
            {traces.length > 0 && (
              <div className="mt-5 border-t border-line pt-5 dark:border-night-line">
                <WeekendTraces traces={traces} linkedKeys={linkedKeys} />
              </div>
            )}
          </>
        }
        mainFooter={
          <div className="space-y-6">
            <SlotGroupHeatGrid responses={responses} slots={slotOptions} />
            {participants}
          </div>
        }
        actions={
          signedIn ? undefined : (
            <Link href="/login?redirect=/sondage" className={ctaClass}>
              Se connecter pour répondre
            </Link>
          )
        }
      >
        {signedIn ? (
          <QuickVoteCard
            key={user.id}
            poll={poll}
            user={user}
            myResponse={myResponse}
            responses={responses}
            slotOptions={slotOptions}
          />
        ) : (
          <p className="max-w-[62ch] text-sm leading-relaxed text-ink-2 dark:text-snow-2">
            Connectez-vous avec votre compte membre pour indiquer vos créneaux et votre groupe.
          </p>
        )}
      </SheetHeader>

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <ShareGroupCard
          message={buildPollShareMessage({ poll, responses, traces, groupName: label })}
        />
      </section>
    </>
  );
}
