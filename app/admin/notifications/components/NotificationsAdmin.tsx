'use client';

import React, { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { BellAlertIcon } from '@heroicons/react/24/outline';
import { sendAdminPushAction } from '@/app/actions/push';
import Badge, { type BadgeVariant } from '@/app/components/ui/Badge';
import { Button } from '@/app/components/ui/Button';
import type { PushNotificationRecord } from '@/app/lib/push/history';
import { PUSH_TOPICS, type PushTopic } from '@/app/lib/push/topics';
import { cn } from '@/app/utils/cn';
import AdminPageHeader from '../../components/AdminPageHeader';
import AdminSection from '../../components/AdminSection';
import { AdminField, AdminInput, AdminTextarea } from '../../components/AdminFields';
import FilterChips from '../../components/FilterChips';
import TablePagination from '../../components/TablePagination';
import { paginate } from '../../components/table-pagination';
import { useTablePaging } from '../../components/useTablePaging';
import {
  adminRowClass,
  adminTableClass,
  adminTableFrameClass,
  adminTbodyClass,
  adminTdClass,
  adminThClass,
  adminTheadClass,
} from '../../components/admin-ui';

export interface Recipient {
  memberId: string;
  name: string;
  devices: number;
  topics: PushTopic[];
}

interface Props {
  configured: boolean;
  devices: number;
  members: number;
  /** Devices that receive committee messages. */
  messageDevices: number;
  /** Members with at least one device, with what they receive. */
  recipients: Recipient[];
  /** Sent and scheduled notifications for the history table (#515). */
  notifications?: PushNotificationRecord[];
}

type HistoryFilter = 'all' | 'scheduled' | 'sent' | 'test';

const TITLE_MAX = 60;
const BODY_MAX = 180;

const TOPIC_LABELS: Record<PushTopic, string> = Object.fromEntries(
  PUSH_TOPICS.map((t) => [t.id, t.label]),
) as Record<PushTopic, string>;

const dateFormatter = new Intl.DateTimeFormat('fr-BE', {
  timeZone: 'Europe/Brussels',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return dateFormatter.format(date);
}

function statusBadge(record: PushNotificationRecord): { label: string; variant: BadgeVariant } {
  if (record.status === 'scheduled') return { label: 'Programmée', variant: 'warning' };
  if (record.status === 'failed') return { label: 'Échec', variant: 'danger' };
  if (record.kind === 'test') return { label: 'Test', variant: 'paper' };
  return { label: 'Envoyée', variant: 'success' };
}

/** « service injoignable », « refus 403 »: why some devices got nothing. */
function errorCauses(errors: PushNotificationRecord['errors']): string {
  return Object.keys(errors ?? {})
    .map((cause) => (cause === 'network' ? 'service injoignable' : `refus ${cause}`))
    .join(', ');
}

/** Back office « Notifications »: committee messages, subscribed members, and sent/scheduled history. */
export default function NotificationsAdmin({
  configured,
  devices,
  members,
  messageDevices,
  recipients,
  notifications: initialNotifications = [],
}: Props): React.ReactElement {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [url, setUrl] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<PushNotificationRecord[]>(initialNotifications);
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');
  const paging = useTablePaging();
  const historyBox = useRef<HTMLDivElement>(null);

  const ready = configured && title.trim() !== '' && body.trim() !== '';

  const counts = useMemo(() => {
    let scheduled = 0;
    let sent = 0;
    let test = 0;
    for (const item of history) {
      if (item.status === 'scheduled') scheduled += 1;
      else if (item.kind === 'test') test += 1;
      else sent += 1;
    }
    return { all: history.length, scheduled, sent, test };
  }, [history]);

  const filteredHistory = useMemo(() => {
    return history.filter((item) => {
      if (historyFilter === 'all') return true;
      if (historyFilter === 'scheduled') return item.status === 'scheduled';
      if (historyFilter === 'test') return item.kind === 'test';
      return item.status !== 'scheduled' && item.kind !== 'test';
    });
  }, [history, historyFilter]);

  const page = useMemo(() => paginate(filteredHistory, paging.state), [filteredHistory, paging.state]);

  const send = async (target: 'all' | 'me'): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const res = await sendAdminPushAction({ title, body, url, target });
      if (!res.success) {
        setError(res.error);
        return;
      }
      const { sent, recipients: totalRecipients, removed } = res.result;
      const nobodyReached = totalRecipients > 0 && sent === 0;
      toast[nobodyReached ? 'error' : 'success'](
        totalRecipients === 0
          ? target === 'me'
            ? 'Aucun appareil à vous : activez les notifications sur /profile.'
            : 'Personne n’a activé les messages du club.'
          : `Envoyé à ${sent} appareil${sent > 1 ? 's' : ''} sur ${totalRecipients}${removed ? ` (${removed} supprimé${removed > 1 ? 's' : ''})` : ''}.`,
      );
      if (res.notification) {
        setHistory((prev) => {
          const scheduledRows = prev.filter((item) => item.status === 'scheduled');
          const sentRows = prev.filter((item) => item.status !== 'scheduled');
          return [...scheduledRows, res.notification, ...sentRows];
        });
      }
      if (target === 'all') {
        setTitle('');
        setBody('');
        setUrl('');
      }
    } catch {
      setError('Envoi impossible. Réessayez dans un instant.');
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Notifications"
        icon={BellAlertIcon}
        sheet="Notifications"
        description="Un message du comité arrive sur les appareils des membres qui ont activé les notifications. Un nouveau sondage et une nouvelle trace sont envoyés tout seuls."
        legend={[
          { term: 'Appareils', value: devices },
          { term: 'Membres', value: members },
          { term: 'Reçoivent les messages', value: messageDevices },
        ]}
      />

      {!configured && (
        <p role="alert" className="text-sm font-semibold text-brand-strong dark:text-brand-soft">
          Notifications non configurées : ajoutez NEXT_PUBLIC_VAPID_PUBLIC_KEY et VAPID_PRIVATE_KEY aux variables d’environnement de l’application dans Dokploy, puis redéployez (voir docs/pwa.md).
        </p>
      )}

      <AdminSection tone="band" title="Nouveau message" description="Court et utile : chaque envoi sonne sur des téléphones.">
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (ready) setConfirming(true);
          }}
        >
          <AdminField label="Titre" htmlFor="push-title" required hint={`${title.length} / ${TITLE_MAX}`}>
            <AdminInput id="push-title" value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} />
          </AdminField>
          <AdminField label="Message" htmlFor="push-body" required hint={`${body.length} / ${BODY_MAX}`}>
            <AdminTextarea id="push-body" value={body} maxLength={BODY_MAX} rows={3} onChange={(e) => setBody(e.target.value)} />
          </AdminField>
          <AdminField
            label="Lien (facultatif)"
            htmlFor="push-url"
            hint="Page ouverte au toucher, par exemple /calendrier. Vide : l’accueil."
          >
            <AdminInput id="push-url" value={url} placeholder="/calendrier" onChange={(e) => setUrl(e.target.value)} />
          </AdminField>

          {error && (
            <p role="alert" className="text-xs font-semibold text-brand-strong dark:text-brand-soft">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            {confirming ? (
              <>
                <Button type="button" variant="admin-primary" isLoading={busy} onClick={() => send('all')}>
                  Confirmer : {messageDevices} appareil{messageDevices > 1 ? 's' : ''}
                </Button>
                <Button type="button" variant="admin-secondary" disabled={busy} onClick={() => setConfirming(false)}>
                  Annuler
                </Button>
              </>
            ) : (
              <>
                <Button type="submit" variant="admin-primary" disabled={!ready || busy}>
                  Envoyer aux membres
                </Button>
                <Button type="button" variant="admin-secondary" disabled={!ready || busy} onClick={() => send('me')}>
                  M’envoyer un test
                </Button>
              </>
            )}
          </div>
        </form>
      </AdminSection>

      <AdminSection
        tone="band"
        flush
        title="Qui reçoit les notifications"
        description="Les membres qui ont activé les notifications sur au moins un appareil, et ce qu’ils reçoivent."
      >
        {recipients.length === 0 ? (
          <p className="px-5 py-6 text-xs text-ink-3 dark:text-snow-3">Personne n’a encore activé les notifications.</p>
        ) : (
          <div className={adminTableFrameClass}>
            <table className={adminTableClass}>
              <caption className="sr-only">Membres qui reçoivent les notifications</caption>
              <thead className={adminTheadClass}>
                <tr>
                  <th scope="col" className={adminThClass}>Membre</th>
                  <th scope="col" className={adminThClass}>Appareils</th>
                  <th scope="col" className={adminThClass}>Reçoit</th>
                </tr>
              </thead>
              <tbody className={adminTbodyClass}>
                {recipients.map((r) => (
                  <tr key={r.memberId} className={adminRowClass}>
                    <td className={adminTdClass + ' font-bold text-ink dark:text-snow'}>{r.name}</td>
                    <td className={adminTdClass + ' tabular-nums'}>{r.devices}</td>
                    <td className={adminTdClass}>
                      {r.topics.length === 0
                        ? '—'
                        : PUSH_TOPICS.filter((topic) => r.topics.includes(topic.id))
                            .map((topic) => topic.label)
                            .join(' · ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminSection>

      <AdminSection
        id="notifications-history"
        tone="band"
        flush
        title="Historique et programmations"
        description="Toutes les notifications envoyées (comité, automatiques, tests) et les prochains envois programmés."
      >
        {history.length > 0 && (
          <div className="border-b border-line px-5 py-3 dark:border-night-line">
            <FilterChips<HistoryFilter>
              label="Filtrer les notifications"
              size="sm"
              value={historyFilter}
              onChange={(next) => {
                setHistoryFilter(next);
                paging.firstPage();
              }}
              options={[
                { value: 'all', label: 'Toutes', count: counts.all },
                { value: 'scheduled', label: 'Programmées', count: counts.scheduled },
                { value: 'sent', label: 'Envoyées', count: counts.sent },
                { value: 'test', label: 'Tests', count: counts.test },
              ]}
            />
          </div>
        )}

        {filteredHistory.length === 0 ? (
          <p className="px-5 py-6 text-xs text-ink-3 dark:text-snow-3">
            {history.length === 0
              ? 'Aucune notification envoyée ou programmée pour le moment.'
              : 'Aucune notification dans cette catégorie.'}
          </p>
        ) : (
          <div ref={historyBox}>
            <div className={cn(adminTableFrameClass, 'table-stack')}>
              <table className={adminTableClass}>
                <caption className="sr-only">Notifications envoyées et programmées</caption>
                <thead className={adminTheadClass}>
                  <tr>
                    <th scope="col" className={adminThClass}>Date</th>
                    <th scope="col" className={adminThClass}>Statut</th>
                    <th scope="col" className={adminThClass}>Type</th>
                    <th scope="col" className={adminThClass}>Notification</th>
                    <th scope="col" className={cn(adminThClass, 'text-right')}>Destinataires</th>
                  </tr>
                </thead>
                <tbody className={adminTbodyClass}>
                  {page.rows.map((item) => {
                    const badge = statusBadge(item);
                    return (
                      <tr key={item.id} className={adminRowClass}>
                        <td data-label="Date" className={cn(adminTdClass, 'whitespace-nowrap tabular-nums text-ink-2 dark:text-snow-2')}>
                          <div>{formatTimestamp(item.at)}</div>
                          {item.schedule && (
                            <div className="mt-0.5 text-xs text-ink-3 dark:text-snow-3">{item.schedule}</div>
                          )}
                        </td>
                        <td data-label="Statut" className={cn(adminTdClass, 'whitespace-nowrap')}>
                          <Badge variant={badge.variant} size="sm">
                            {badge.label}
                          </Badge>
                        </td>
                        <td data-label="Type" className={cn(adminTdClass, 'whitespace-nowrap text-ink-2 dark:text-snow-2')}>
                          {TOPIC_LABELS[item.topic]}
                        </td>
                        <td data-label="Notification" className={adminTdClass}>
                          <p className="font-bold text-ink dark:text-snow">{item.title}</p>
                          {item.body && (
                            <p className="mt-0.5 max-w-md text-xs text-ink-2 dark:text-snow-2">{item.body}</p>
                          )}
                          <p className="mt-0.5 text-xs text-ink-3 dark:text-snow-3">
                            {item.actor ? item.actor : 'Comité'}
                            {item.url && item.url !== '/' ? ` · ${item.url}` : ''}
                          </p>
                        </td>
                        <td data-label="Destinataires" className={cn(adminTdClass, 'whitespace-nowrap text-right tabular-nums')}>
                          {item.status === 'scheduled' ? (
                            <span className="text-ink-2 dark:text-snow-2">
                              {item.recipients} appareil{item.recipients > 1 ? 's' : ''}
                            </span>
                          ) : (
                            <div>
                              <span className="font-semibold text-ink dark:text-snow">
                                {item.sent} / {item.recipients}
                              </span>
                              {item.failed > 0 && (
                                <div className="text-xs text-brand-strong dark:text-brand-soft">
                                  {item.failed} échec{item.failed > 1 ? 's' : ''}
                                  {item.errors ? ` (${errorCauses(item.errors)})` : ''}
                                </div>
                              )}
                              {item.removed > 0 && (
                                <div className="text-xs text-ink-2 dark:text-snow-2">
                                  {item.removed} inscription{item.removed > 1 ? 's' : ''} expirée{item.removed > 1 ? 's' : ''}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <TablePagination
              paging={paging}
              range={page}
              label="Pages de l’historique des notifications"
              scrollTarget={historyBox}
            />
          </div>
        )}
      </AdminSection>
    </div>
  );
}
