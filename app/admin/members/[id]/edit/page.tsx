'use client';

import React, { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { EnvelopeIcon } from '@heroicons/react/24/outline';
import AdminPageHeader from '../../../components/AdminPageHeader';
import AdminRecordUnavailable, { type RecordLoadFailure } from '../../../components/AdminRecordUnavailable';
import AdminFormActions from '../../../components/AdminFormActions';
import MemberBadgePanel from './MemberBadgePanel';
import MemberFormFields, {
  EMPTY_MEMBER_FORM,
  type MemberFormData,
} from '../../components/MemberFormFields';
import { Spinner } from '@/app/components/ui/Spinner';
import { composeMemberName, memberNameParts } from '@/app/lib/member-name';
import { isValidPhotoUrl } from '@/app/features/members/lib/directory';
import { INVITE_LABEL, memberInvitationHref } from '@/app/lib/auth/member-invitation';

interface EditMemberPageProps {
  params: Promise<{ id: string }>;
}

export default function EditMemberPage({ params }: EditMemberPageProps): React.ReactElement {
  const { id } = use(params);
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [failure, setFailure] = useState<RecordLoadFailure | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState<MemberFormData>(EMPTY_MEMBER_FORM);
  // From the saved record, not the form: an address still being typed would not let the member in.
  const [invitation, setInvitation] = useState<string | null>(null);

  useEffect(() => {
    const fetchMember = async (): Promise<void> => {
      try {
        const response = await fetch(`/api/admin/members/${id}`);
        if (response.ok) {
          const data = await response.json();
          // Members from before the split get a first guess from their full name; the admin corrects it.
          const { firstName, lastName } = memberNameParts(data);
          setInvitation(memberInvitationHref({ firstName, email: data.email }));
          setFormData({
            firstName,
            lastName,
            email: data.email || '',
            phone: data.phone || '',
            bio: data.bio || '',
            // A placeholder image is not a portrait: the field starts empty.
            photoUrl: isValidPhotoUrl(data.photoUrl) ? data.photoUrl : '',
            photoPosition: data.photoPosition || 'center center',
            stravaId: data.stravaId || '',
            role: data.role || ['Member'],
            cotisation2026Status: data.cotisation2026Status || 'pending',
            // A date field shows nothing for a full timestamp, which older records hold.
            cotisation2026PaidAt: (data.cotisation2026PaidAt || '').slice(0, 10),
            ffbcLicenseNumber: data.ffbcLicenseNumber || '',
            iceContactName: data.iceContactName || '',
            iceContactPhone: data.iceContactPhone || '',
            iceRelationship: data.iceRelationship || '',
            preferredGroup: data.preferredGroup || '',
          });
        } else {
          setFailure(response.status === 404 ? 'missing' : 'failed');
        }
      } catch (error) {
        console.error('Error fetching member:', error);
        setFailure('failed');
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
        // 400/403/404 carry a French reason, e.g. a member deleted meanwhile.
        const body = [400, 403, 404].includes(response.status) ? await response.json().catch(() => null) : null;
        toast.error(body?.error || 'Erreur lors de la mise à jour du membre');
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

  if (failure) {
    return (
      <AdminRecordUnavailable
        failure={failure}
        missingTitle="Ce membre n’existe plus"
        backHref="/admin/members"
        backLabel="Retour à l’annuaire"
      />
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
        actions={invitation ? [{ label: INVITE_LABEL, href: invitation, icon: EnvelopeIcon, variant: 'secondary' }] : []}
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
