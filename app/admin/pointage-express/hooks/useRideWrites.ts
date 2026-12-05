'use client';

import React, { useEffect, useEffectEvent, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { CalendarEvent, Member } from '@/app/types';
import {
  plural,
  type AttendanceEntry,
  type AttendanceMap,
  type PrefillAnswer,
  type ScanTick,
} from '../lib/pointage-express';
import {
  applyTick,
  dropEntry,
  dropRider,
  enqueueTick,
  pendingForEvent,
  replayOutcome,
  tickRequestBody,
  type QueuedTick,
} from '../lib/tick-queue';
import { readTickQueue, updateTickQueue } from '../lib/tick-queue-store';

/** The browser says the device has no network (a captive or dead network can still say online). */
const isOffline = (): boolean => typeof navigator !== 'undefined' && navigator.onLine === false;

/**
 * The start sheet's writes to /api/admin/attendance: tick or untick a rider (optimistic, rolled
 * back for that rider only on failure), tick the weekend poll's respondents and undo it, and
 * "Terminer la sortie". The page keeps the state; this hook only changes it.
 */
export interface RideWrites {
  /** Tick or untick a rider; a scanned tag or QR code (`scan`) only ever ticks someone present. */
  handleToggleAttendance: (member: Member, scan?: ScanTick) => Promise<void>;
  prefillFromPoll: (auto: boolean) => Promise<void>;
  endEvent: () => Promise<void>;
  /** Riders whose write is in flight. */
  isUpdating: Record<string, boolean>;
  /** Sends the waiting ticks now (also runs on load and when the network comes back). */
  flushQueue: () => Promise<void>;
  /** The waiting ticks are being sent. */
  isSyncing: boolean;
  isPrefilling: boolean;
  isEnding: boolean;
}

export function useRideWrites({
  currentEvent,
  presentMemberIds,
  eventAttendance,
  resolvedGroupByMemberId,
  groupBucket,
  setAttendanceMap,
  setPollPrefilled,
  endMailSent,
  setEndMailSent,
}: {
  currentEvent: CalendarEvent | undefined;
  presentMemberIds: Set<string>;
  eventAttendance: Record<string, AttendanceEntry>;
  resolvedGroupByMemberId: Map<string, string>;
  groupBucket: (code: string) => string;
  setAttendanceMap: React.Dispatch<React.SetStateAction<AttendanceMap>>;
  setPollPrefilled: React.Dispatch<React.SetStateAction<Record<string, string[]>>>;
  endMailSent: Record<string, string>;
  setEndMailSent: React.Dispatch<React.SetStateAction<Record<string, string>>>;
}): RideWrites {
  const [isPrefilling, setIsPrefilling] = useState(false);
  const [isEnding, setIsEnding] = useState(false);
  const [isUpdating, setIsUpdating] = useState<Record<string, boolean>>({});
  const [isSyncing, setIsSyncing] = useState(false);
  const flushing = useRef(false);

  const keepForLater = (tick: QueuedTick): void => {
    updateTickQueue((q) => enqueueTick(q, tick));
    toast.info(
      `Hors réseau : ${tick.name} reste ${tick.action === 'add' ? 'pointé' : 'retiré'} et sera synchronisé au retour du réseau.`,
      {
        duration: 2500,
      }
    );
  };

  /**
   * Sends the waiting ticks in the order they were made. Stops at the first one the network or
   * the session cannot carry (it stays queued); a tick the server refuses for good is dropped
   * and the sheet shows the server's state again.
   */
  const flushQueue = async (): Promise<void> => {
    if (flushing.current || isOffline()) return;
    const waiting = readTickQueue();
    if (waiting.length === 0) return;
    flushing.current = true;
    setIsSyncing(true);
    let sent = 0;
    const refused: QueuedTick[] = [];
    let sessionExpired = false;
    try {
      for (const tick of waiting) {
        let status: number;
        try {
          const res = await fetch('/api/admin/attendance', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(tickRequestBody(tick)),
          });
          status = res.status;
        } catch {
          break; // still no network: try again later
        }
        const outcome = replayOutcome(status);
        if (outcome === 'retry-later') {
          sessionExpired = status === 401;
          break;
        }
        updateTickQueue((q) => dropEntry(q, tick));
        if (outcome === 'sent') {
          sent++;
          setAttendanceMap((prev) => applyTick(prev, tick));
        } else {
          refused.push(tick);
          setAttendanceMap((prev) => applyTick(prev, tick, true));
        }
      }
    } finally {
      flushing.current = false;
      setIsSyncing(false);
    }
    if (sent > 0)
      toast.success(`${plural(sent, 'pointage synchronisé', 'pointages synchronisés')}.`, {
        duration: 2000,
      });
    if (refused.length > 0) {
      toast.error(
        `${plural(refused.length, 'pointage refusé', 'pointages refusés')} par le serveur à la synchro : ${refused
          .map((t) => t.name)
          .join(', ')}. Vérifiez ces coureurs.`
      );
    }
    if (sessionExpired)
      toast.error(
        'Session expirée : reconnectez-vous, les pointages en attente restent sur cet appareil.'
      );
  };

  // Waiting ticks go out when the page opens and each time the network comes back.
  const flushOnEvent = useEffectEvent(() => void flushQueue());
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sends the ticks left on the device by an earlier visit
    flushOnEvent();
    const onOnline = (): void => flushOnEvent();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, []);

  // Toggle pointage handler. A scanned tag or QR code (`scan`) only ever ticks someone present.
  const handleToggleAttendance = async (member: Member, scan?: ScanTick): Promise<void> => {
    if (!currentEvent) {
      toast.error('Veuillez sélectionner une sortie cycliste.');
      return;
    }

    const isCurrentlyPresent = presentMemberIds.has(member.id);
    if (scan && isCurrentlyPresent) {
      toast.info(`${member.name} est déjà pointé(e) présent(e).`);
      return;
    }
    const action = isCurrentlyPresent ? 'remove' : 'add';
    // Canonical group code: current attendance, poll answer, usual group, then /leaderboard. May be '' (unset).
    const resolvedGroup = resolvedGroupByMemberId.get(member.id) || '';
    const memberGroup = resolvedGroup ? groupBucket(resolvedGroup) : '';
    const previousEntry: AttendanceEntry | undefined = eventAttendance[member.id];

    // Optional haptic feedback on mobile
    if (typeof window !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(25);
      } catch {
        // ignore
      }
    }

    const markedAt = new Date().toISOString();
    // Optimistic update
    setAttendanceMap((prev) => {
      const next = { ...prev };
      const currentEvMap = { ...(next[currentEvent.id] || {}) };

      if (action === 'add') {
        currentEvMap[member.id] = { name: member.name, group: memberGroup, markedAt };
      } else {
        delete currentEvMap[member.id];
      }

      next[currentEvent.id] = currentEvMap;
      return next;
    });

    setIsUpdating((prev) => ({ ...prev, [member.id]: true }));

    // This tick supersedes a waiting one of the same rider (it comes back if this one is refused).
    const queuedBefore = pendingForEvent(readTickQueue(), currentEvent.id).get(member.id);
    if (queuedBefore) updateTickQueue((q) => dropRider(q, currentEvent.id, member.id));
    const tick: QueuedTick = {
      eventId: currentEvent.id,
      isoDate: currentEvent.isoDate,
      memberId: member.id,
      name: member.name,
      group: memberGroup,
      action,
      ...(scan?.sig ? { tagSig: scan.sig } : {}),
      queuedAt: markedAt,
    };

    try {
      if (isOffline()) {
        keepForLater(tick);
        return;
      }
      let res: Response;
      try {
        // A signed tag: the server checks the signature before ticking (403 / 503 otherwise).
        res = await fetch('/api/admin/attendance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(tickRequestBody(tick)),
        });
      } catch {
        // No answer at all: the network is down. The tick stays on the sheet and waits.
        keepForLater(tick);
        return;
      }

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { code?: string } | null;
        throw new Error(body?.code ?? 'update-failed');
      }

      toast.success(
        action === 'remove'
          ? `${member.name} retiré du pointage`
          : scan?.via === 'nfc'
            ? `${member.name} pointé par NFC`
            : scan?.via === 'qr'
              ? `Pointage QR validé : ${member.name} !`
              : `${member.name} pointé présent`,
        { duration: 1500 }
      );
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      toast.error(
        code === 'tag-invalid'
          ? `Tag non reconnu pour ${member.name} : signature invalide. Il faut le réécrire depuis « Mon pass membre ».`
          : code === 'tag-not-configured'
            ? 'Pointage par tag désactivé : la clé de signature manque sur le serveur. Pointez à la main.'
            : 'Pointage refusé par le serveur. Veuillez réessayer.'
      );
      if (queuedBefore) updateTickQueue((q) => enqueueTick(q, queuedBefore));
      // Rollback this member only: other ticks (and the poll pre-check) stay as they are.
      setAttendanceMap((prev) => {
        const currentEvMap = { ...(prev[currentEvent.id] || {}) };
        if (previousEntry) currentEvMap[member.id] = previousEntry;
        else delete currentEvMap[member.id];
        return { ...prev, [currentEvent.id]: currentEvMap };
      });
    } finally {
      setIsUpdating((prev) => ({ ...prev, [member.id]: false }));
    }
  };

  // Unticks what a pre-check ticked (the toast's "Annuler").
  const undoPollPrefill = async (eventId: string, memberIds: string[]): Promise<void> => {
    try {
      const res = await fetch('/api/admin/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId, action: 'undo-prefill', memberIds }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { removed: string[]; prefilled: string[] };
      setAttendanceMap((prev) => {
        const evMap = { ...(prev[eventId] || {}) };
        data.removed.forEach((id) => delete evMap[id]);
        return { ...prev, [eventId]: evMap };
      });
      setPollPrefilled((prev) => ({ ...prev, [eventId]: data.prefilled }));
      toast.info(`Pré-cochage annulé (${plural(data.removed.length, 'membre', 'membres')})`);
    } catch {
      toast.error("Impossible d'annuler le pré-cochage. Décochez les membres à la main.");
    }
  };

  /**
   * Ticks the weekend poll's respondents for the selected ride. `auto`: the automatic pre-check
   * on the ride's day, which the server runs once per ride (whatever the phone).
   */
  const prefillFromPoll = async (auto: boolean): Promise<void> => {
    if (!currentEvent) return;
    const eventId = currentEvent.id;
    setIsPrefilling(true);
    try {
      const res = await fetch('/api/admin/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId, action: 'prefill-poll', onlyIfFirst: auto }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as PrefillAnswer;

      // The server's view of the ride: also shows ticks made meanwhile on another phone.
      setAttendanceMap((prev) => ({
        ...prev,
        [eventId]: Object.fromEntries(
          Object.entries(data.members ?? {}).map(([id, m]) => [
            id,
            { name: m.name, group: m.group, markedAt: m.markedAt },
          ])
        ),
      }));
      setPollPrefilled((prev) => ({ ...prev, [eventId]: data.prefilled ?? [] }));

      const ids = data.added.map((m) => m.memberId);
      if (ids.length > 0) {
        toast.success(
          `${plural(ids.length, 'répondant du sondage pré-coché', 'répondants du sondage pré-cochés')}. Décochez les absents.`,
          {
            duration: 10000,
            action: { label: 'Annuler', onClick: () => void undoPollPrefill(eventId, ids) },
          }
        );
      } else if (!auto) {
        toast.info('Aucun nouveau répondant à cocher.');
      }
    } catch {
      toast.error(
        auto
          ? 'Pré-cochage du sondage impossible. Utilisez « Cocher les répondants ».'
          : 'Erreur de connexion. Veuillez réessayer.'
      );
    } finally {
      setIsPrefilling(false);
    }
  };

  /**
   * "Terminer la sortie": mails the admins and road captains the ride's Carré Vert to check. The
   * evening cron does the same for the rides of the day that nobody ended by hand.
   */
  const endEvent = async (): Promise<void> => {
    if (!currentEvent) return;
    const eventId = currentEvent.id;
    const resend = Boolean(endMailSent[eventId]);
    if (
      resend &&
      !window.confirm(
        'Cet e-mail a déjà été envoyé. Le renvoyer aux administrateurs et capitaines ?'
      )
    )
      return;
    setIsEnding(true);
    try {
      const res = await fetch('/api/admin/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId, action: 'end-event', force: resend }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        status?: string;
        recipients?: number;
        at?: string;
        error?: string;
      };
      if (data.status === 'sent') {
        setEndMailSent((prev) => ({ ...prev, [eventId]: new Date().toISOString() }));
        toast.success(
          `E-mail envoyé à ${plural(data.recipients ?? 0, 'destinataire', 'destinataires')} pour vérifier le Carré Vert.`
        );
      } else if (data.status === 'already-sent' && data.at) {
        setEndMailSent((prev) => ({ ...prev, [eventId]: data.at as string }));
        toast.info('Cet e-mail a déjà été envoyé pour cette sortie.');
      } else if (data.status === 'nothing-to-check') {
        toast.info('Personne n’est pointé et aucun répondant au sondage : rien à vérifier.');
      } else if (data.status === 'not-configured') {
        toast.error('L’envoi d’e-mails n’est pas configuré sur le serveur (SMTP).');
      } else if (data.status === 'no-recipient') {
        toast.error('Aucun destinataire : aucun administrateur ni capitaine n’a d’adresse e-mail.');
      } else {
        toast.error('Envoi impossible. Veuillez réessayer.');
      }
    } catch {
      toast.error('Erreur de connexion. Veuillez réessayer.');
    } finally {
      setIsEnding(false);
    }
  };

  return {
    handleToggleAttendance,
    prefillFromPoll,
    endEvent,
    isUpdating,
    isPrefilling,
    isEnding,
    flushQueue,
    isSyncing,
  };
}
