'use client';

import React, { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import AdminPageHeader from '../../../components/AdminPageHeader';
import AdminFormActions from '../../../components/AdminFormActions';
import MemberBadgePanel from './MemberBadgePanel';
import MemberFormFields, {
  EMPTY_MEMBER_FORM,
  type MemberFormData,
} from '../../components/MemberFormFields';
import { Spinner } from '@/app/components/ui/Spinner';
import { composeMemberName, memberNameParts } from '@/app/lib/member-name';

interface EditMemberPageProps {
  params: Promise<{ id: string }>;
}

export default function EditMemberPage({ params }: EditMemberPageProps): React.ReactElement {
  const { id } = use(params);
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState<MemberFormData>(EMPTY_MEMBER_FORM);

  useEffect(() => {
    const fetchMember = async (): Promise<void> => {
      try {
        const response = await fetch(`/api/admin/members/${id}`);
        if (response.ok) {
          const data = await response.json();
          // Members from before the split get a first guess from their full name; the admin corrects it.
          const { firstName, lastName } = memberNameParts(data);
          setFormData({
            firstName,
            lastName,
            email: data.email || '',
            phone: data.phone || '',
            bio: data.bio || '',
            photoUrl: data.photoUrl || '',
            photoPosition: data.photoPosition || 'center center',
            stravaId: data.stravaId || '',
            role: data.role || ['Member'],
            cotisation2026Status: data.cotisation2026Status || 'pending',
            cotisation2026PaidAt: data.cotisation2026PaidAt || '',
            ffbcLicenseNumber: data.ffbcLicenseNumber || '',
            iceContactName: data.iceContactName || '',
            iceContactPhone: data.iceContactPhone || '',
            iceRelationship: data.iceRelationship || '',
            preferredGroup: data.preferredGroup || '',
          });
        }
      } catch (error) {
        console.error('Error fetching member:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchMember();
  }, [id]);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const response = await fetch(`/api/admin/members/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        // `name` stays the display name "Prénom Nom" read by the public pages.
        body: JSON.stringify({
          ...formData,
          // An unset group stays unset: never overwrite it with a default.
          preferredGroup: formData.preferredGroup || null,
          name: composeMemberName(formData.firstName, formData.lastName),
        }),
      });

      if (response.ok) {
        const result = await response.json().catch(() => ({}));
        if (result.cotisationOnly) {
          // The rest of the form was not saved: say so instead of a full success.
          toast.success(
            'Cotisation mise à jour. Les autres champs de ce compte ne sont modifiables que par un administrateur.'
          );
        } else {
          toast.success('Membre mis à jour avec succès !');
        }
        router.push('/admin/members');
        router.refresh();
      } else {
        toast.error('Erreur lors de la mise à jour du membre');
      }
    } catch (error) {
      console.error('Error updating member:', error);
      toast.error('Erreur lors de la mise à jour du membre');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Spinner size="md" />
      </div>
    );
  }

  const displayName = composeMemberName(formData.firstName, formData.lastName);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        variant="compact"
        backHref="/admin/members"
        backLabel="Retour à l’annuaire des membres"
        title="Modifier le membre"
        description={displayName || undefined}
      />

      <form onSubmit={handleSubmit} className="space-y-6">
        <MemberFormFields
          mode="edit"
          value={formData}
          onChange={(patch) => setFormData((prev) => ({ ...prev, ...patch }))}
          buildUploadPath={(timestamp) => `members/${id}/avatar-${timestamp}.jpg`}
        />

        <AdminFormActions
          cancelHref="/admin/members"
          submitLabel="Enregistrer les modifications"
          isSubmitting={isSubmitting}
        />
      </form>

      <MemberBadgePanel memberId={id} />
    </div>
  );
}
