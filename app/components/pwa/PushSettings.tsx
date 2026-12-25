'use client';

import React, { useEffect, useId, useState } from 'react';
import { toast } from 'sonner';
import { getPushTopicsAction as serverGetPushTopicsAction, removePushSubscriptionAction as serverRemovePushSubscriptionAction, savePushSubscriptionAction as serverSavePushSubscriptionAction } from '@/app/actions/push';
import { Button } from '@/app/components/ui/Button';
import { isPushEnabled, vapidPublicKey } from '@/app/lib/push/config';
import { currentSubscription, hasOutdatedKey, needsIosInstall, pushSupported, subscribeDevice, unsubscribeDevice } from '@/app/lib/push/client';
import { PUSH_TOPICS, PUSH_TOPIC_IDS, type PushTopic } from '@/app/lib/push/topics';
import { isPractising, viaPractice } from '@/app/lib/brevet/gate';

// The practice of « Le Brevet » answers these itself (docs/brevet.md).
const getPushTopicsAction = viaPractice('getPushTopicsAction', () => serverGetPushTopicsAction);
const removePushSubscriptionAction = viaPractice('removePushSubscriptionAction', () => serverRemovePushSubscriptionAction);
const savePushSubscriptionAction = viaPractice('savePushSubscriptionAction', () => serverSavePushSubscriptionAction);

type State = 'loading' | 'unsupported' | 'ios' | 'denied' | 'off' | 'on';

/**
 * « Notifications » on /profile (docs/pwa.md): this device opts in, then picks which topics it
 * receives (committee messages, new sondage, new trace, post-ride review). Renders nothing while push is off.
 */
export default function PushSettings(): React.ReactElement | null {
  const headingId = useId();
  const [state, setState] = useState<State>('loading');
  const [topics, setTopics] = useState<PushTopic[]>([...PUSH_TOPIC_IDS]);
  const [saved, setSaved] = useState<PushTopic[]>([]);
  const [busy, setBusy] = useState(false);
  /** This browser was subscribed, but the server can no longer reach it: the member must opt in again. */
  const [lapsed, setLapsed] = useState(false);

  useEffect(() => {
    if (isPractising()) return;
    let cancelled = false;
    (async () => {
      if (needsIosInstall()) return setState('ios');
      if (!pushSupported()) return setState('unsupported');
      if (Notification.permission === 'denied') return setState('denied');
      const subscription = await currentSubscription();
      const stored = subscription ? await getPushTopicsAction(subscription.endpoint) : null;
      if (cancelled) return;
      if (stored) {
        setTopics(stored);
        setSaved(stored);
      }
      const active = Boolean(subscription && stored && !hasOutdatedKey(subscription, vapidPublicKey()));
      setLapsed(Boolean(subscription) && !active);
      setState(active ? 'on' : 'off');
    })().catch(() => !cancelled && setState('unsupported'));
    return () => {
      cancelled = true;
    };
  }, []);

  // The practice never touches the notifications this device really receives.
  if (!isPushEnabled() || isPractising()) return null;

  const save = async (chosen: PushTopic[]): Promise<void> => {
    setBusy(true);
    try {
      const subscription = await subscribeDevice(vapidPublicKey());
      if (!subscription) {
        setState('denied');
        return;
      }
      const { endpoint, keys } = subscription.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      const result = await savePushSubscriptionAction({ endpoint, keys, topics: chosen });
      if (result.success) {
        setSaved(chosen);
        setLapsed(false);
        setState('on');
        toast.success('Notifications enregistrées.');
      } else {
        toast.error(result.error);
      }
    } catch {
      toast.error('Activation impossible. Réessayez dans un instant.');
    } finally {
      setBusy(false);
    }
  };

  const disable = async (): Promise<void> => {
    setBusy(true);
    try {
      const endpoint = await unsubscribeDevice();
      if (endpoint) await removePushSubscriptionAction(endpoint);
      setSaved([]);
      setLapsed(false);
      setState('off');
      toast.success('Notifications désactivées sur cet appareil.');
    } catch {
      toast.error('Désactivation impossible. Réessayez dans un instant.');
    } finally {
      setBusy(false);
    }
  };

  const toggle = (id: PushTopic): void =>
    setTopics((prev) => (prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]));

  const dirty = state === 'on' && [...topics].sort().join() !== [...saved].sort().join();

  return (
    <section
      id="notifications"
      aria-labelledby={headingId}
      className="scroll-mt-20 rounded-md border border-line bg-white p-6 sm:p-8 dark:border-night-line dark:bg-night-2"
    >
      <p className="font-narrow text-legend font-bold uppercase tracking-[0.12em] text-brand dark:text-brand-soft">
        App Blanmont
      </p>
      <h2 id={headingId} className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl dark:text-snow">
        Notifications
      </h2>
      <p className="mt-1 text-xs text-ink-3 sm:text-sm dark:text-snow-3">
        Une alerte sur cet appareil, même quand le site est fermé. Réglage propre à chaque appareil.
      </p>

      {state === 'loading' && <p className="mt-5 text-sm text-ink-3 dark:text-snow-3">Chargement…</p>}
      {state === 'unsupported' && (
        <p className="mt-5 text-sm text-ink-3 dark:text-snow-3">Ce navigateur ne permet pas les notifications.</p>
      )}
      {state === 'ios' && (
        <p className="mt-5 text-sm text-ink-3 dark:text-snow-3">
          Sur iPhone et iPad, installez d’abord l’app (Partager → Sur l’écran d’accueil), puis ouvrez-la pour activer les
          notifications.
        </p>
      )}
      {state === 'denied' && (
        <p className="mt-5 text-sm font-semibold text-brand dark:text-brand-soft">
          Les notifications sont bloquées pour ce site : autorisez-les dans les réglages du navigateur, puis rechargez la page.
        </p>
      )}

      {(state === 'off' || state === 'on') && (
        <>
          {lapsed && state === 'off' && (
            <p className="mt-5 text-sm font-semibold text-brand dark:text-brand-soft">
              Les notifications ne sont plus actives sur cet appareil : réactivez-les ci-dessous.
            </p>
          )}
          <ul className="mt-5 divide-y divide-paper-2 border-y border-line dark:divide-night-line dark:border-night-line">
            {PUSH_TOPICS.map((topic) => {
              const id = `notif-${topic.id}`;
              return (
                <li key={topic.id} className="flex items-center gap-3 py-3">
                  <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
                    <span className="block text-sm font-semibold text-ink dark:text-snow">{topic.label}</span>
                    <span className="block text-xs text-ink-3 dark:text-snow-3">{topic.hint}</span>
                  </label>
                  <input
                    id={id}
                    type="checkbox"
                    role="switch"
                    {...({ switch: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
                    checked={topics.includes(topic.id)}
                    onChange={() => toggle(topic.id)}
                    className="h-5 w-10 shrink-0 cursor-pointer accent-brand focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand"
                  />
                </li>
              );
            })}
          </ul>
          {topics.length === 0 && (
            <p className="mt-3 text-sm font-semibold text-brand dark:text-brand-soft">Gardez au moins un type de notification.</p>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            {state === 'off' ? (
              <Button type="button" onClick={() => save(topics)} disabled={busy || topics.length === 0}>
                {busy ? 'Activation…' : 'Activer sur cet appareil'}
              </Button>
            ) : (
              <>
                <Button type="button" onClick={() => save(topics)} disabled={busy || !dirty || topics.length === 0}>
                  {busy ? 'Enregistrement…' : 'Enregistrer'}
                </Button>
                <Button type="button" variant="outline" onClick={disable} disabled={busy}>
                  Désactiver
                </Button>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
