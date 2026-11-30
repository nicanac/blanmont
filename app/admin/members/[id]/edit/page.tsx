'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowsUpDownIcon } from '@heroicons/react/24/outline';
import Link from 'next/link';
import Image from 'next/image';
import { use } from 'react';
import { useImageUpload } from '@/app/hooks/useImageUpload';
import { toast } from 'sonner';
import {
  parseVerticalPosition,
  formatVerticalPosition,
  VERTICAL_PRESETS,
} from '@/app/lib/imagePosition';

import MemberRoleSelector from '../../components/MemberRoleSelector';
import AdminPageHeader from '../../../components/AdminPageHeader';
import AdminFormActions from '../../../components/AdminFormActions';
import { ADMIN_SECTION_HEADING } from '../../../components/AdminSection';
import { Spinner } from '@/app/components/ui/Spinner';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import { PACE_GROUPS, type CyclingGroup } from '@/app/constants/cycling';
import { composeMemberName, memberNameParts } from '@/app/lib/member-name';
import { AdminFileInput, adminInputClass, adminLabelClass } from '../../../components/AdminFields';

interface EditMemberPageProps {
  params: Promise<{ id: string }>;
}

export default function EditMemberPage({ params }: EditMemberPageProps): React.ReactElement {
  const { fullName: groupFullName } = useGroupLabels();
  const { id } = use(params);
  const router = useRouter();
  const { uploadImage, isUploading: isImageUploading, progress: uploadProgress } = useImageUpload();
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
    preferredGroup: 'B' as CyclingGroup,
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
            preferredGroup: data.preferredGroup || 'B',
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


  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      try {
        // Use a consistent path structure: members/{uid}/avatar-{timestamp}.jpg
        const timestamp = Date.now();
        const path = `members/${id}/avatar-${timestamp}.jpg`;
        const url = await uploadImage(file, path);
        setFormData(prev => ({ ...prev, photoUrl: url }));
        toast.success('Photo mise à jour avec succès !');
      } catch (error) {
        console.error('Error uploading image:', error);
        toast.error('Erreur lors du téléchargement de l\'image');
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const response = await fetch(`/api/admin/members/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        // `name` stays the display name "Prénom Nom" read by the public pages.
        body: JSON.stringify({ ...formData, name: composeMemberName(formData.firstName, formData.lastName) }),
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

            {/* Photo URL & Placement */}
            <div className="md:col-span-2 space-y-4 pt-2 border-t border-line dark:border-night-line">
              <div className="flex items-center justify-between">
                <label htmlFor="photoUrl" className="block text-xs sm:text-sm font-semibold text-ink dark:text-snow">
                  Photo de profil &amp; Cadrage
                </label>
                <Link
                  href="/admin/members/photos"
                  className="text-xs font-semibold text-brand hover:underline"
                >
                  Ouvrir l&apos;atelier de cadrage global →
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 items-start">
                {/* 4:5 Portrait Live Preview */}
                <div className="sm:col-span-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-ink-3 mb-1.5 dark:text-snow-3">
                    Aperçu rendu /members (4:5)
                  </p>
                  <div className="relative aspect-[4/5] w-full max-w-[200px] mx-auto sm:mx-0 overflow-hidden rounded-lg border border-line bg-night-2 shadow-xs dark:border-night-line">
                    {formData.photoUrl ? (
                      <Image
                        src={formData.photoUrl}
                        alt="Aperçu photo"
                        fill
                        unoptimized
                        sizes="200px"
                        style={{ objectPosition: formData.photoPosition || 'center center' }}
                        className="object-cover"
                      />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center text-xs font-semibold text-snow-3">
                        Aucune photo
                      </div>
                    )}
                    <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 text-xs font-mono font-bold text-white">
                      {parseVerticalPosition(formData.photoPosition)}% Y
                    </span>
                  </div>
                </div>

                {/* Upload & Position Controls */}
                <div className="sm:col-span-2 space-y-4">
                  <div className="flex flex-col gap-3">
                    <AdminFileInput
                      id="member-photo-file-upload"
                      accept="image/*"
                      aria-label="Téléverser une nouvelle photo de profil"
                      onChange={handleImageSelect}
                      disabled={isImageUploading}
                    />

                    {isImageUploading && (
                      <div className="h-1.5 w-full rounded-full bg-paper-2 overflow-hidden dark:bg-night-3">
                        <div 
                          className="h-full bg-brand transition-all duration-300" 
                          style={{ width: `${uploadProgress}%` }} 
                        />
                      </div>
                    )}

                    <input
                      type="text"
                      id="photoUrl"
                      aria-label="URL manuelle de la photo du membre"
                      placeholder="Ou entrer une URL manuelle (https://...)"
                      value={formData.photoUrl}
                      onChange={(e) => setFormData({ ...formData, photoUrl: e.target.value })}
                      className={adminInputClass}
                    />
                  </div>

                  {/* Positioning slider and presets */}
                  {formData.photoUrl && (
                    <div className="rounded-md border border-line bg-paper p-3.5 space-y-3 dark:bg-night dark:border-night-line">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-ink flex items-center gap-1.5 dark:text-snow">
                          <ArrowsUpDownIcon className="h-3.5 w-3.5 text-brand" />
                          <span>Alignement vertical</span>
                        </span>
                        <span className="font-mono font-bold text-brand">
                          {parseVerticalPosition(formData.photoPosition)}%
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {VERTICAL_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() =>
                              setFormData((prev) => ({ ...prev, photoPosition: preset.position }))
                            }
                            className={`rounded px-2.5 py-1 text-xs font-semibold uppercase tracking-wider border transition-colors ${
                              Math.abs(parseVerticalPosition(formData.photoPosition) - preset.percent) <= 12
                                ? 'bg-ink text-white border-ink'
                                : 'bg-white text-ink border-line hover:bg-paper-2'
                            } dark:text-snow dark:border-night-line`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>

                      <input
                        id="member-photo-vertical-position"
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        aria-label="Ajuster l'alignement vertical de la photo"
                        value={parseVerticalPosition(formData.photoPosition)}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            photoPosition: formatVerticalPosition(Number(e.target.value)),
                          }))
                        }
                        className="w-full accent-brand cursor-pointer"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>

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
              <div className="rounded-md border border-amber-500/20 bg-amber-500/5 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-900">
                    Contact d&apos;urgence en peloton
                  </span>
                  <span className="text-xs text-amber-800">Accessible aux capitaines</span>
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
                  value={formData.preferredGroup}
                  onChange={(e) => setFormData({ ...formData, preferredGroup: e.target.value as typeof formData.preferredGroup })}
                  className={adminInputClass}
                >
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
