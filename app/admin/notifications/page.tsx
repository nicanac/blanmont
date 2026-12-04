import React from 'react';
import type { Metadata } from 'next';
import { vapidServerConfig } from '@/app/lib/push/config';
import { listSubscriptions } from '@/app/lib/push/store';
import { getMembers } from '@/app/lib/firebase/members';
import { PUSH_TOPIC_IDS, type PushTopic } from '@/app/lib/push/topics';
import NotificationsAdmin from './components/NotificationsAdmin';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Notifications | Administration CC Blanmont',
  description: 'Envoyer une notification aux membres qui les ont activées sur leur appareil.',
};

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
    />
  );
}
