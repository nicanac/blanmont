import React from 'react';
import type { Metadata } from 'next';
import { vapidServerConfig } from '@/app/lib/push/config';
import { listSubscriptions } from '@/app/lib/push/store';
import { getMembers } from '@/app/lib/firebase/members';
import { PUSH_TOPIC_IDS, type PushTopic } from '@/app/lib/push/topics';
import { listPushLog } from '@/app/lib/push/log';
import { nextWeekendPollRun } from '@/app/lib/push/schedule';
import { getWeekendPollByDate } from '@/app/lib/firebase/polls';
import NotificationsAdmin, { type NotificationRow } from './components/NotificationsAdmin';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Notifications | Administration CC Blanmont',
  description: 'Envoyer une notification aux membres qui les ont activées sur leur appareil.',
};

/** Brussels wall-clock time, formatted on the server so the client renders the same string. */
const whenFormat = new Intl.DateTimeFormat('fr-BE', {
  timeZone: 'Europe/Brussels',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const dayFormat = new Intl.DateTimeFormat('fr-BE', { timeZone: 'UTC', day: 'numeric', month: 'long' });

/**
 * Planned row for the weekend poll cron, then every logged send, newest first (#515). When the
 * poll of that weekend already exists, the cron creates nothing and no push leaves.
 */
async function notificationRows(sondageDevices: number): Promise<NotificationRow[]> {
  const run = nextWeekendPollRun();
  const existing = await getWeekendPollByDate(run.weekendIsoDate).catch(() => null);
  const weekend = dayFormat.format(new Date(`${run.weekendIsoDate}T00:00:00Z`));
  const planned: NotificationRow = {
    id: `planned-weekend-poll-${run.weekendIsoDate}`,
    status: existing ? 'skipped' : 'planned',
    at: run.runAt.toISOString(),
    when: whenFormat.format(run.runAt),
    topic: 'sondage',
    title: 'Nouveau sondage',
    body: existing
      ? `Le sondage du week-end du ${weekend} existe déjà : rien ne partira.`
      : `Sondage du week-end du ${weekend}, créé automatiquement.`,
    url: '/sondage',
    by: 'Automatique',
    recipients: sondageDevices,
  };
  // Unreadable (no database in local mock mode): only the planned row.
  const sent = await listPushLog().catch(() => []);
  return [
    planned,
    ...sent.map(
      (e): NotificationRow => ({
        id: e.id,
        status: e.target === 'me' ? 'test' : 'sent',
        at: e.sentAt,
        when: whenFormat.format(new Date(e.sentAt)),
        topic: e.topic,
        title: e.title,
        body: e.body,
        url: e.url,
        by: e.sender?.name || 'Automatique',
        recipients: e.recipients,
        sent: e.sent,
        failed: e.failed,
        removed: e.removed,
      }),
    ),
  ];
}

export default async function AdminNotificationsPage(): Promise<React.ReactElement> {
  const configured = vapidServerConfig() !== null;
  // Unreadable (no database in local mock mode): show zero devices rather than failing the page.
  const subs = configured ? await listSubscriptions().catch(() => []) : [];
  // One row per member: name, devices and the topics they receive. Unknown ids (deleted members) stay listed.
  const names = new Map((await getMembers().catch(() => [])).map((m) => [m.id, m.name] as const));
  const recipients = [...new Set(subs.map((s) => s.memberId))]
    .map((memberId) => {
      const own = subs.filter((s) => s.memberId === memberId);
      return {
        memberId,
        name: names.get(memberId) ?? 'Membre inconnu',
        devices: own.length,
        topics: PUSH_TOPIC_IDS.filter((topic) => own.some((s) => s.topics.includes(topic))),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const byTopic = Object.fromEntries(
    PUSH_TOPIC_IDS.map((topic) => [topic, subs.filter((s) => s.topics.includes(topic)).length]),
  ) as Record<PushTopic, number>;
  return (
    <NotificationsAdmin
      configured={configured}
      devices={subs.length}
      members={new Set(subs.map((s) => s.memberId)).size}
      messageDevices={byTopic.message}
      recipients={recipients}
      notifications={await notificationRows(byTopic.sondage)}
    />
  );
}
