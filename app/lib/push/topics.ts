/**
 * Web push topics (docs/pwa.md « Notifications »). Client-safe: no server imports.
 * A device subscribes once and picks which topics it receives.
 */
export const PUSH_TOPICS = [
  { id: 'message', label: 'Messages du club', hint: 'Un message envoyé par le comité.' },
  { id: 'sondage', label: 'Nouveau sondage', hint: 'Le sondage du week-end est ouvert.' },
  { id: 'trace', label: 'Nouvelle trace', hint: 'Un nouveau parcours est publié.' },
  {
    id: 'avis',
    label: 'Avis sur la sortie',
    hint: 'Le lendemain d’une sortie roulée, noter son parcours.',
    // Devices saved before this date never saw the choice: they get it until the member saves again.
    since: '2026-12-07T00:00:00.000Z',
  },
  {
    id: 'prive',
    label: 'Messages privés',
    hint: 'Un membre vous a écrit.',
    // Sent to one member only (app/actions/messages.ts), never broadcast by the back office.
    // Devices saved before private messages existed get it until the member saves again.
    since: '2026-12-08T00:00:00.000Z',
  },
] as const;

export type PushTopic = (typeof PUSH_TOPICS)[number]['id'];

export const PUSH_TOPIC_IDS = PUSH_TOPICS.map((t) => t.id) as [PushTopic, ...PushTopic[]];

export function isPushTopic(value: unknown): value is PushTopic {
  return typeof value === 'string' && (PUSH_TOPIC_IDS as readonly string[]).includes(value);
}

/**
 * Topics a stored device receives. Topics are opt-out: a topic added after the device was last saved
 * (`savedAt`, its `updatedAt`) is on, since the member never had the chance to untick it; once they
 * save their choice again, the stored list is final.
 */
export function effectiveTopics(stored: readonly unknown[], savedAt?: string | null): PushTopic[] {
  const own = stored.filter(isPushTopic);
  const added = PUSH_TOPICS.filter(
    (t) => 'since' in t && !own.includes(t.id) && (!savedAt || savedAt < t.since)
  ).map((t) => t.id);
  return PUSH_TOPIC_IDS.filter((id) => own.includes(id) || added.includes(id));
}
