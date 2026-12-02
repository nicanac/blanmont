'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { use } from 'react';
import { toast } from 'sonner';

import MemberRoleSelector from '../../components/MemberRoleSelector';
import MemberPhotoField from '../../components/MemberPhotoField';
import AdminPageHeader from '../../../components/AdminPageHeader';
import AdminFormActions from '../../../components/AdminFormActions';
import { ADMIN_SECTION_HEADING } from '../../../components/AdminSection';
import { Spinner } from '@/app/components/ui/Spinner';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import { PACE_GROUPS, type CyclingGroup } from '@/app/constants/cycling';
import { composeMemberName, memberNameParts } from '@/app/lib/member-name';
import { adminInputClass, adminLabelClass } from '../../../components/AdminFields';

interface EditMemberPageProps {
  params: Promise<{ id: string }>;
}

export default function EditMemberPage({ params }: EditMemberPageProps): React.ReactElement {
  const { fullName: groupFullName } = useGroupLabels();
  const { id } = use(params);
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    bio: '',
    photoUrl: '',
    photoPosition: 'center center',
    stravaId: '',
    role: ['Member'] as string[],
    cotisation2026Status: 'pending' as 'paid' | 'pending' | 'exempt' | 'honorary',
    cotisation2026PaidAt: '',
    ffbcLicenseNumber: '',
    iceContactName: '',
    iceContactPhone: '',
    iceRelationship: '',
    preferredGroup: '' as CyclingGroup | '',
  });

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
            preferredGroup: (data.preferredGroup as CyclingGroup) || '',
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
          preferredGroup: formData.preferredGroup || null,
          name: composeMemberName(formData.firstName, formData.lastName),
        }),
      });

      if (response.ok) {
        toast.success('Membre mis à jour avec succès !');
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

  return (
    <div className="space-y-6">
      <AdminPageHeader
        variant="compact"
        backHref="/admin/members"
        backLabel="Retour à l’annuaire des membres"
        title="Modifier le membre"
        description="Mettre à jour les informations, rôles et statuts du membre."
      />

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="rounded-lg border border-line bg-white p-6 sm:p-8 shadow-xs dark:bg-night-2 dark:border-night-line">
          <div className="grid gap-6 md:grid-cols-2">
            {/* Nom + Prénom (#362): the directory sorts on Nom */}
            <div>
              <label htmlFor="lastName" className={adminLabelClass}>
                Nom *
              </label>
              <input
                type="text"
                id="lastName"
                required
                autoComplete="family-name"
                value={formData.lastName}
                onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                className={adminInputClass}
              />
            </div>

            <div>
              <label htmlFor="firstName" className={adminLabelClass}>
                Prénom *
              </label>
              <input
                type="text"
                id="firstName"
                required
                autoComplete="given-name"
                value={formData.firstName}
                onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                className={adminInputClass}
              />
            </div>

            {/* Email */}
            <div>
              <label htmlFor="email" className={adminLabelClass}>
                Email
              </label>
              <input
                type="email"
                id="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className={adminInputClass}
              />
            </div>

            <MemberPhotoField
              photoUrl={formData.photoUrl}
              photoPosition={formData.photoPosition}
              onChange={(patch) => setFormData((prev) => ({ ...prev, ...patch }))}
              buildUploadPath={(timestamp) => `members/${id}/avatar-${timestamp}.jpg`}
            />

            {/* Strava ID */}
            <div>
              <label htmlFor="stravaId" className={adminLabelClass}>
                Identifiant Strava
              </label>
              <input
                type="text"
                id="stravaId"
                placeholder="ex: 12345678"
                value={formData.stravaId}
                onChange={(e) => setFormData({ ...formData, stravaId: e.target.value })}
                className={adminInputClass}
              />
            </div>

            {/* Bio */}
            <div className="md:col-span-2">
              <label htmlFor="bio" className={adminLabelClass}>
                Bio &amp; Présentation
              </label>
              <textarea
                id="bio"
                rows={3}
                placeholder="Courte présentation, anecdotes ou parcours du cycliste..."
                value={formData.bio}
                onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                className={adminInputClass}
              />
            </div>

            {/* Affiliation, Cotisation & Sécurité (ICE) */}
            <div className="md:col-span-2 pt-6 border-t border-line space-y-4 dark:border-night-line">
              <h2 className={ADMIN_SECTION_HEADING}>
                Cotisation, licence FFBC et sécurité (urgence)
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label htmlFor="member-edit-cotisation" className={adminLabelClass}>
                    Statut Cotisation Annuelle
                  </label>
                  <select
                    id="member-edit-cotisation"
                    value={formData.cotisation2026Status}
                    onChange={(e) => setFormData({ ...formData, cotisation2026Status: e.target.value as typeof formData.cotisation2026Status })}
                    className={adminInputClass}
                  >
                    <option value="pending">En attente de paiement</option>
                    <option value="paid">À jour (payée)</option>
                    <option value="exempt">Non affilié</option>
                    <option value="honorary">Membre d&apos;Honneur</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="member-edit-cotisation-date" className={adminLabelClass}>
                    Date de règlement
                  </label>
                  <input
                    id="member-edit-cotisation-date"
                    type="date"
                    value={formData.cotisation2026PaidAt}
                    onChange={(e) => setFormData({ ...formData, cotisation2026PaidAt: e.target.value })}
                    className={adminInputClass}
                  />
                </div>

                <div>
                  <label htmlFor="member-edit-licence" className={adminLabelClass}>
                    N° Licence FFBC
                  </label>
                  <input
                    id="member-edit-licence"
                    type="text"
                    placeholder="ex: FFBC-2026-8491"
                    value={formData.ffbcLicenseNumber}
                    onChange={(e) => setFormData({ ...formData, ffbcLicenseNumber: e.target.value })}
                    className={adminInputClass}
                  />
                </div>
                <div>
                  <label htmlFor="member-edit-phone" className={adminLabelClass}>
                    Mobile ou téléphone
                  </label>
                  <input
                    id="member-edit-phone"
                    type="tel"
                    autoComplete="tel"
                    placeholder="ex: +32 479 12 34 56"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className={adminInputClass}
                  />
                </div>
              </div>

              {/* ICE Contact */}
              <div className="rounded-md border border-ambre/20 bg-ambre/5 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-ambre-ink">
                    Contact d&apos;urgence en peloton
                  </span>
                  <span className="text-xs text-ambre-ink">Accessible aux capitaines</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="member-edit-ice-name" className={adminLabelClass}>
                      Nom du proche
                    </label>
                    <input
                      id="member-edit-ice-name"
                      type="text"
                      placeholder="ex: Marie Dupont"
                      value={formData.iceContactName}
                      onChange={(e) => setFormData({ ...formData, iceContactName: e.target.value })}
                      className={adminInputClass}
                    />
                  </div>

                  <div>
                    <label htmlFor="member-edit-ice-phone" className={adminLabelClass}>
                      Téléphone d&apos;urgence
                    </label>
                    <input
                      id="member-edit-ice-phone"
                      type="tel"
                      placeholder="ex: +32 479 98 76 54"
                      value={formData.iceContactPhone}
                      onChange={(e) => setFormData({ ...formData, iceContactPhone: e.target.value })}
                      className={adminInputClass}
                    />
                  </div>

                  <div>
                    <label htmlFor="member-edit-ice-relation" className={adminLabelClass}>
                      Lien de parenté
                    </label>
                    <input
                      id="member-edit-ice-relation"
                      type="text"
                      placeholder="ex: Épouse, Parent, Ami"
                      value={formData.iceRelationship}
                      onChange={(e) => setFormData({ ...formData, iceRelationship: e.target.value })}
                      className={adminInputClass}
                    />
                  </div>
                </div>
              </div>

              {/* Preferred Group */}
              <div className="max-w-xs">
                <label htmlFor="member-edit-group" className={adminLabelClass}>
                  Groupe habituel d&apos;allure
                </label>
                <select
                  id="member-edit-group"
                  name="preferredGroup"
                  value={formData.preferredGroup}
                  onChange={(e) => setFormData({ ...formData, preferredGroup: e.target.value as CyclingGroup | '' })}
                  className={adminInputClass}
                >
                  <option value="">Non défini</option>
                  {PACE_GROUPS.map((g) => (
                    <option key={g.id} value={g.id}>
                      {groupFullName(g.id)} ({g.speed})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Roles Section */}
            <div className="md:col-span-2 pt-4 border-t border-line dark:border-night-line">
              <MemberRoleSelector
                roles={formData.role}
                onChange={(newRoles) => setFormData({ ...formData, role: newRoles })}
              />
            </div>
          </div>
        </div>

        <AdminFormActions
          cancelHref="/admin/members"
          submitLabel="Enregistrer les modifications"
          isSubmitting={isSubmitting}
        />
      </form>
    </div>
  );
}
