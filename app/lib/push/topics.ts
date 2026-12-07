/**
 * Web push topics (docs/pwa.md « Notifications »). Client-safe: no server imports.
 * A device subscribes once and picks which topics it receives.
 */
export const PUSH_TOPICS = [
  { id: 'message', label: 'Messages du club', hint: 'Un message envoyé par le comité.' },
  { id: 'sondage', label: 'Nouveau sondage', hint: 'Le sondage du week-end est ouvert.' },
  { id: 'trace', label: 'Nouvelle trace', hint: 'Un nouveau parcours est publié.' },
  // Sent to one member only (app/actions/messages.ts), never broadcast by the back office.
  { id: 'prive', label: 'Messages privés', hint: 'Un membre vous a écrit.' },
] as const;

export type PushTopic = (typeof PUSH_TOPICS)[number]['id'];

export const PUSH_TOPIC_IDS = PUSH_TOPICS.map((t) => t.id) as [PushTopic, ...PushTopic[]];
