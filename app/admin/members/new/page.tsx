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
        toast.success('Membre créé avec succès !');
        router.push('/admin/members');
        router.refresh();
      } else {
        toast.error('Erreur lors de la création du membre');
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
