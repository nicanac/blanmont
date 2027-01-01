'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import AdminPageHeader from '../../components/AdminPageHeader';
import AdminFormActions from '../../components/AdminFormActions';
import MemberFormFields, {
  EMPTY_MEMBER_FORM,
  type MemberFormData,
} from '../components/MemberFormFields';
import { composeMemberName } from '@/app/lib/member-name';
import { INVITE_LABEL, memberInvitationHref } from '@/app/lib/auth/member-invitation';
import { adminTextLinkClass } from '../../components/admin-ui';

export default function NewMemberPage(): React.ReactElement {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Stable per form visit so every upload of this draft lands in the same folder.
  const [uploadFolder] = useState(() => Math.random().toString(36).slice(2, 10));
  const [formData, setFormData] = useState<MemberFormData>(EMPTY_MEMBER_FORM);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/admin/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // `name` stays the display name "Prénom Nom" read by the public pages.
        body: JSON.stringify({
          ...formData,
          name: composeMemberName(formData.firstName, formData.lastName),
        }),
      });

      if (response.ok) {
        const invitation = memberInvitationHref(formData);
        // Nothing is sent by itself: the officer invites the member from here, or later from the record.
        toast.success('Membre créé avec succès !', {
          ...(invitation
            ? {
                duration: 15_000,
                action: (
                  <a href={invitation} className={adminTextLinkClass}>
                    {INVITE_LABEL}
                  </a>
                ),
              }
            : { description: 'Sans adresse e-mail, ce membre ne peut pas se connecter.' }),
        });
        router.push('/admin/members');
        router.refresh();
      } else {
        // 400/403 carry a French reason, e.g. an address another member already has.
        const body = [400, 403].includes(response.status) ? await response.json().catch(() => null) : null;
        toast.error(body?.error || 'Erreur lors de la création du membre');
      }
    } catch (error) {
      console.error('Error creating member:', error);
      toast.error('Erreur lors de la création du membre');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        variant="compact"
        backHref="/admin/members"
        backLabel="Retour à l’annuaire des membres"
        title="Nouveau membre"
      />

      <form onSubmit={handleSubmit} className="space-y-6">
        <MemberFormFields
          mode="new"
          value={formData}
          onChange={(patch) => setFormData((prev) => ({ ...prev, ...patch }))}
          // The id does not exist yet, so files go under a one-off folder (#287).
          buildUploadPath={(timestamp) => `members/new-${uploadFolder}/avatar-${timestamp}.jpg`}
        />

        <AdminFormActions
          cancelHref="/admin/members"
          submitLabel="Créer le membre"
          submittingLabel="Création…"
          isSubmitting={isSubmitting}
        />
      </form>
    </div>
  );
}
