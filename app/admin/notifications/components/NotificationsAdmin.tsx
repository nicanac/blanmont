'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import { BellAlertIcon } from '@heroicons/react/24/outline';
import { sendAdminPushAction } from '@/app/actions/push';
import { Button } from '@/app/components/ui/Button';
import AdminPageHeader from '../../components/AdminPageHeader';
import AdminSection from '../../components/AdminSection';
import { AdminField, AdminInput, AdminTextarea } from '../../components/AdminFields';

interface Props {
  configured: boolean;
  devices: number;
  members: number;
  /** Devices that receive committee messages. */
  messageDevices: number;
}

const TITLE_MAX = 60;
const BODY_MAX = 180;

/** Back office « Notifications »: a committee message to every subscribed device, or a test to oneself. */
export default function NotificationsAdmin({ configured, devices, members, messageDevices }: Props): React.ReactElement {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [url, setUrl] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ready = configured && title.trim() !== '' && body.trim() !== '';

  const send = async (target: 'all' | 'me'): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const res = await sendAdminPushAction({ title, body, url, target });
      if (!res.success) {
        setError(res.error);
        return;
      }
      const { sent, recipients, removed } = res.result;
      toast.success(
        recipients === 0
          ? target === 'me'
            ? 'Aucun appareil à vous : activez les notifications sur /profile.'
            : 'Personne n’a activé les messages du club.'
          : `Envoyé à ${sent} appareil${sent > 1 ? 's' : ''} sur ${recipients}${removed ? ` (${removed} supprimé${removed > 1 ? 's' : ''})` : ''}.`,
      );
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
          Notifications non configurées : ajoutez NEXT_PUBLIC_VAPID_PUBLIC_KEY et VAPID_PRIVATE_KEY dans Vercel (voir docs/pwa.md).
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
    </div>
  );
}
