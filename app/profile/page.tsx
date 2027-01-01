'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useRequireAuth } from '../hooks/useRequireAuth';
import { updateProfilePhotoAction as serverUpdateProfilePhotoAction, getMemberProfileAction as serverGetMemberProfileAction, updateMemberEmergencyAction as serverUpdateMemberEmergencyAction } from '../actions';
import { isStaleActionError, showStaleVersionToast } from '../lib/stale-action';
import Cropper from 'react-easy-crop';
import {
  getCroppedImgWithin,
  isLowResolutionCrop,
  SERVER_ACTION_PHOTO_BYTES,
} from '../lib/canvasUtils';
import { PHOTO_WIDTH } from '../lib/cloudinary-url';
import { MemberAvatar } from '../components/ui/MemberAvatar';
import { rolesLabel } from '../constants/roles';
import { memberCotisationState } from '../lib/member-pass';
import { SheetHeader } from '../components/carte/SheetHeader';
import Link from 'next/link';
import {
  CameraIcon,
  EnvelopeIcon,
  PhoneIcon,
  ArrowPathIcon,
  ShieldCheckIcon,
  CheckCircleIcon,
  ClockIcon,
  QrCodeIcon,
  ShoppingBagIcon,
} from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import { Spinner } from '../components/ui/Spinner';
import { UploadProgress } from '../components/ui/UploadProgress';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import { useIsStandalone } from '@/app/hooks/useIsStandalone';
import AppDashboardSettings from '@/app/components/app-dashboard/AppDashboardSettings';
import PushSettings from '@/app/components/pwa/PushSettings';
import { ChangePasswordCard } from '@/app/components/profile/ChangePasswordCard';
import { PACE_GROUPS, type CyclingGroup } from '@/app/constants/cycling';
import { Select } from '@/app/components/ui/Select';
import { ProfileCompletenessCard } from '@/app/components/profile/ProfileCompletenessCard';
import { profileCompleteness, type ProfileField } from '@/app/lib/profile-completeness';
import { viaPractice } from '@/app/lib/brevet/gate';

// The practice of « Le Brevet » answers these itself (docs/brevet.md).
const updateProfilePhotoAction = viaPractice('updateProfilePhotoAction', () => serverUpdateProfilePhotoAction);
const getMemberProfileAction = viaPractice('getMemberProfileAction', () => serverGetMemberProfileAction);
const updateMemberEmergencyAction = viaPractice('updateMemberEmergencyAction', () => serverUpdateMemberEmergencyAction);

// Helper function to read file as Data URL
const readFile = (file: File): Promise<string> => {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(reader.result as string), false);
    reader.readAsDataURL(file);
  });
};

export default function ProfilePage(): React.ReactElement | null {
  const { updateUser } = useAuth();
  // Waits for the session check before redirecting a visitor to /login?redirect=/profile (#273).
  const { user, ready } = useRequireAuth('/profile');
  const { fullName: groupFullName } = useGroupLabels();
  const isApp = useIsStandalone();
  const [isEditingPhoto, setIsEditingPhoto] = useState(false);
  const [isSavingPhoto, setIsSavingPhoto] = useState(false);
  const [photoStage, setPhotoStage] = useState('Préparation de la photo…');

  // Cropper State
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  const onCropComplete = useCallback((_croppedArea: unknown, pixelCrop: { x: number; y: number; width: number; height: number }) => {
    setCroppedAreaPixels(pixelCrop);
  }, []);

  const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      try {
        const imageDataUrl = await readFile(file);
        setImageSrc(imageDataUrl);
        setIsEditingPhoto(true);
      } catch {
        toast.error('Impossible de lire le fichier image sélectionné.');
      }
    }
  };

  const handleSave = async (): Promise<void> => {
    if (!imageSrc || !croppedAreaPixels || !user) return;

    setIsSavingPhoto(true);
    setPhotoStage('Préparation de la photo…');
    const toastId = toast.loading('Recadrage et téléversement de votre photo...');

    try {
      // The portrait is printed ~1160 device px wide on /members (#260): up to 1600 px, and
      // smaller or more compressed only when the JPEG would pass the 1 MB Server Action limit.
      const croppedBlob = await getCroppedImgWithin(
        imageSrc,
        croppedAreaPixels,
        SERVER_ACTION_PHOTO_BYTES
      );
      if (!croppedBlob) {
        throw new Error('Impossible de préparer la photo recadrée.');
      }
      const lowResolution = isLowResolutionCrop(croppedAreaPixels);
      const formData = new FormData();
      formData.append('file', croppedBlob, 'profile.jpg');
      formData.append('memberId', user.id);

      setPhotoStage('Téléversement et enregistrement de la photo…');
      const newUrl = await updateProfilePhotoAction(formData);

      if (newUrl) {
        updateUser({ avatarUrl: newUrl });
        toast.success('Photo de profil mise à jour.', { id: toastId });
        if (lowResolution) {
          toast.warning(
            'Photo de faible résolution : elle sera floue sur la page Membres. Choisissez une photo plus grande ou dézoomez.'
          );
        }
      } else {
        toast.error('Erreur lors de la mise à jour de la photo.', { id: toastId });
      }

      setIsEditingPhoto(false);
      setImageSrc(null);
    } catch (e) {
      console.error(e);
      const detail = e instanceof Error && e.message ? ` (${e.message})` : '';
      toast.error(`Une erreur est survenue lors de l’enregistrement.${detail}`, { id: toastId });
    } finally {
      setIsSavingPhoto(false);
    }
  };

  const handleCancel = (): void => {
    setIsEditingPhoto(false);
    setImageSrc(null);
  };

  const [profileData, setProfileData] = useState<{
    cotisation2026Status?: 'paid' | 'pending' | 'exempt' | 'honorary';
    cotisation2026PaidAt?: string;
    ffbcLicenseNumber?: string;
    iceContactName?: string;
    iceContactPhone?: string;
    iceRelationship?: string;
    preferredGroup?: CyclingGroup;
    phone?: string;
    /** Phone-app dashboard blocks (app/lib/app-dashboard.ts), as stored. */
    appDashboard?: unknown;
  } | null>(null);
  const [isEditingEmergency, setIsEditingEmergency] = useState(false);
  const [isSavingEmergency, setIsSavingEmergency] = useState(false);
  const [emergencyForm, setEmergencyForm] = useState({
    phone: '',
    ffbcLicenseNumber: '',
    iceContactName: '',
    iceContactPhone: '',
    iceRelationship: '',
    preferredGroup: 'B' as CyclingGroup,
  });
  // Field to focus once the form is open (a link of the « Profil complété » checklist).
  const focusFieldRef = useRef<ProfileField | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const focusProfileField = (field: ProfileField): void => {
    const target = document.getElementById(`profile-field-${field}`);
    target?.scrollIntoView?.({ block: 'center' });
    target?.focus();
  };

  useEffect(() => {
    if (!isEditingEmergency || !focusFieldRef.current) return;
    focusProfileField(focusFieldRef.current);
    focusFieldRef.current = null;
  }, [isEditingEmergency]);

  useEffect(() => {
    if (user) {
      getMemberProfileAction()
        .then((data) => {
          if (data) {
            setProfileData(data);
            setEmergencyForm({
              phone: data.phone || user.phone || '',
              ffbcLicenseNumber: data.ffbcLicenseNumber || '',
              iceContactName: data.iceContactName || '',
              iceContactPhone: data.iceContactPhone || '',
              iceRelationship: data.iceRelationship || '',
              preferredGroup: (data.preferredGroup as CyclingGroup) || 'B',
            });
          }
        })
        .catch(console.error);
    }
  }, [user]);

  // Loader while the session is checked (or while a visitor is sent to the login page).
  if (!ready || !user) {
    return (
      <div className="min-h-screen bg-paper dark:bg-night flex items-center justify-center p-8">
        <Spinner size="lg" label="Vérification de votre session..." />
      </div>
    );
  }

  const handleSaveEmergency = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setIsSavingEmergency(true);
    try {
      const result = await updateMemberEmergencyAction(emergencyForm);
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      setProfileData((prev) => ({ ...prev, ...emergencyForm }));
      setIsEditingEmergency(false);
      toast.success('Coordonnées d’urgence mises à jour.');
    } catch (err: unknown) {
      if (isStaleActionError(err)) {
        showStaleVersionToast();
      } else {
        const error = err as Error;
        toast.error(error.message || 'Erreur lors de l’enregistrement');
      }
    } finally {
      setIsSavingEmergency(false);
    }
  };

  const roleText = rolesLabel(user.role);
  const cotisation = memberCotisationState(profileData ?? {});
  const hasIce = Boolean(profileData?.iceContactName && profileData?.iceContactPhone);
  const completeness = profileCompleteness({
    photoUrl: user.avatarUrl,
    phone: profileData?.phone || user.phone,
    iceContactName: profileData?.iceContactName,
    iceContactPhone: profileData?.iceContactPhone,
    iceRelationship: profileData?.iceRelationship,
    ffbcLicenseNumber: profileData?.ffbcLicenseNumber,
    preferredGroup: profileData?.preferredGroup,
  });

  /** A checklist link: the photo opens the picker, every other field opens the form on it. */
  const fixField = (field: ProfileField): void => {
    if (field === 'photo') {
      photoInputRef.current?.click();
      return;
    }
    if (isEditingEmergency) {
      focusProfileField(field);
      return;
    }
    focusFieldRef.current = field;
    setIsEditingEmergency(true);
  };

  return (
    <div className="min-h-screen bg-paper dark:bg-night transition-colors duration-200">
      <SheetHeader
        sheet="Espace membre"
        focus={{ x: 50, y: 50 }}
        title="Mon profil membre"
        description="Gérez vos coordonnées personnelles, votre contact d'urgence ICE et vos accès au Club."
        legend={[
          { term: 'Membre', value: user.name || 'Membre du club' },
          {
            term: 'Rôle',
            value: roleText,
          },
          { term: 'Club', value: 'CC Saint-Martin Blanmont' },
        ]}
      />
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6 lg:grid lg:max-w-7xl lg:grid-cols-12 lg:gap-x-12 lg:px-8">
        {/* User Avatar Card & Status */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-md border border-line bg-white dark:border-night-line dark:bg-night-2 p-6 space-y-5">
            <MemberAvatar
              name={user.name}
              photoUrl={user.avatarUrl}
              width={PHOTO_WIDTH.portrait}
              sizes="(max-width: 1024px) 100vw, 400px"
              className="group aspect-square w-full text-5xl"
            >
              {/* Photo Change Action Overlay */}
              <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity flex items-center justify-center p-4">
                <label className="inline-flex items-center gap-2 rounded-md bg-white dark:bg-night-2 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-ink dark:text-snow hover:bg-paper-2 dark:hover:bg-night-3 cursor-pointer transition-colors shadow-md">
                  <CameraIcon className="h-4 w-4 text-brand" />
                  <span>Modifier la photo</span>
                  <input
                    ref={photoInputRef}
                    id="profile-field-photo"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={onFileChange}
                    disabled={isSavingPhoto}
                  />
                </label>
              </div>
            </MemberAvatar>

            <div className="text-center space-y-2">
              <span className="inline-flex items-center rounded-full bg-brand/10 text-brand-strong dark:text-brand-soft px-3 py-0.5 text-xs font-bold uppercase tracking-wider">
                {roleText}
              </span>
              <p className="text-xs text-ink-3 dark:text-snow-3">
                Membre du Club Cyclo Saint-Martin de Blanmont
              </p>
            </div>

            {/* Cotisation 2026 & FFBC Status Pill */}
            <div className="pt-4 border-t border-paper-2 dark:border-night-line space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3">Cotisation annuelle</span>
                {cotisation === 'a-jour' ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-vert-tint text-vert-strong border border-vert/30 dark:bg-vert/15 dark:text-vert-vif dark:border-vert/40">
                    <CheckCircleIcon className="h-3.5 w-3.5" /> En règle
                  </span>
                ) : cotisation === 'honneur' ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-vert-tint text-vert-strong border border-vert/30 dark:bg-vert/15 dark:text-vert-vif dark:border-vert/40">
                    <CheckCircleIcon className="h-3.5 w-3.5" /> Membre d&apos;Honneur
                  </span>
                ) : cotisation === 'non-affilie' ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-paper-2 text-ink-2 border border-line dark:bg-night-3 dark:text-snow-2 dark:border-night-line">
                    Non affilié
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-ambre/10 text-ambre-ink border border-ambre/40 dark:bg-ambre-ink/40 dark:text-ambre dark:border-ambre/40">
                    <ClockIcon className="h-3.5 w-3.5" /> {cotisation === 'expiree' ? 'Expirée' : 'En attente'}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-ink-3 dark:text-snow-3">Licence FFBC</span>
                <span className="font-narrow tabular-nums font-medium text-ink dark:text-snow">
                  {profileData?.ffbcLicenseNumber || 'Non renseignée'}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-ink-3 dark:text-snow-3">Allure de référence</span>
                <span className="font-bold text-ink dark:text-snow">
                  {groupFullName(profileData?.preferredGroup || 'B')}
                </span>
              </div>

              {/* Link to Official Digital Pass */}
              <div className="pt-2 space-y-2">
                <Link
                  href="/profile/commandes"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md border border-line dark:border-night-line text-ink dark:text-snow text-xs font-bold uppercase tracking-wider hover:bg-paper-2 dark:hover:bg-night-3 transition-colors min-h-[44px]"
                >
                  <ShoppingBagIcon className="h-4 w-4 text-brand" />
                  <span>Mes commandes</span>
                </Link>
                <Link
                  href="/profile/pass"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-ink hover:bg-night-line dark:bg-white dark:hover:bg-paper-2 text-white dark:text-ink text-xs font-bold uppercase tracking-wider transition-colors shadow-2xs min-h-[44px]"
                >
                  <QrCodeIcon className="h-4 w-4 text-brand" />
                  <span>Pass sécurité et carte numérique</span>
                </Link>
              </div>
            </div>
          </div>

          {profileData && <ProfileCompletenessCard completeness={completeness} onFix={fixField} />}
        </div>

        {/* Cropper Modal */}
        {isEditingPhoto && imageSrc && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          >
            <div className="bg-white dark:bg-night-2 rounded-lg border border-line dark:border-night-line overflow-hidden w-full max-w-md shadow-2xl animate-in zoom-in-95">
              <div className="p-4 border-b border-paper-2 dark:border-night-line flex items-center justify-between">
                <h3 className="text-sm font-bold text-ink dark:text-snow uppercase tracking-wider">
                  Recadrer votre photo
                </h3>
                <span className="text-xs text-ink-3 dark:text-snow-3">Format carré 1:1</span>
              </div>

              <div className="relative h-80 w-full bg-night">
                <Cropper
                  image={imageSrc}
                  crop={crop}
                  zoom={zoom}
                  aspect={1}
                  onCropChange={setCrop}
                  onCropComplete={onCropComplete}
                  onZoomChange={setZoom}
                />
              </div>

              <div className="p-5 flex flex-col gap-4 bg-white dark:bg-night-2">
                <div className="space-y-1">
                  <label htmlFor="zoom-range" className="text-xs font-bold uppercase tracking-wider text-ink-2 dark:text-snow-2">
                    Zoom
                  </label>
                  <input
                    id="zoom-range"
                    type="range"
                    value={zoom}
                    min={1}
                    max={3}
                    step={0.05}
                    onChange={(e) => setZoom(Number(e.target.value))}
                    className="w-full accent-brand"
                  />
                </div>

                {isSavingPhoto && <UploadProgress value={null} label={photoStage} />}
                <div className="flex justify-end gap-2.5 pt-2 border-t border-paper-2 dark:border-night-line">
                  <button
                    type="button"
                    onClick={handleCancel}
                    disabled={isSavingPhoto}
                    className="px-4 py-2 text-xs font-semibold uppercase tracking-wider text-ink-2 dark:text-snow-2 hover:bg-paper-2 dark:hover:bg-night-3 rounded-md transition-colors min-h-[44px]"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={isSavingPhoto}
                    className="inline-flex items-center gap-2 px-5 py-2 bg-brand hover:bg-brand-strong text-white text-xs font-semibold uppercase tracking-wider rounded-md shadow-md transition-colors disabled:opacity-50 min-h-[44px]"
                  >
                    {isSavingPhoto && <ArrowPathIcon className="h-4 w-4 animate-spin" />}
                    <span>{isSavingPhoto ? 'Enregistrement...' : 'Enregistrer la photo'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Member Details & Emergency Contact Section */}
        <div className="lg:col-span-7 mt-8 lg:mt-0 space-y-6">
          {/* Identity Card */}
          <div className="rounded-md border border-line bg-white dark:border-night-line dark:bg-night-2 p-6 sm:p-8 space-y-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink dark:text-snow">
                {user.name}
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-ink-3 dark:text-snow-3">
                Fiche individuelle du coureur et coordonnées de contact.
              </p>
            </div>

            <div className="divide-y divide-paper-2 dark:divide-night-line text-xs sm:text-sm">
              <div className="flex items-center justify-between py-3.5">
                <span className="flex items-center gap-2 font-medium text-ink-2 dark:text-snow-2">
                  <EnvelopeIcon className="h-4 w-4 text-ink-3 dark:text-snow-3" />
                  <span>Adresse e-mail</span>
                </span>
                <span className="font-semibold text-ink dark:text-snow select-all">{user.email}</span>
              </div>

              <div className="flex items-center justify-between py-3.5">
                <span className="flex items-center gap-2 font-medium text-ink-2 dark:text-snow-2">
                  <PhoneIcon className="h-4 w-4 text-ink-3 dark:text-snow-3" />
                  <span>Téléphone mobile</span>
                </span>
                <span className="font-semibold text-ink dark:text-snow tabular-nums select-all">
                  {emergencyForm.phone || user.phone || 'Non renseigné'}
                </span>
              </div>
            </div>
          </div>

          {/* ICE Emergency Contact Card */}
          <div className="rounded-md border border-line bg-white dark:border-night-line dark:bg-night-2 p-6 sm:p-8 space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <ShieldCheckIcon className="h-5 w-5 text-brand" />
                  <h3 className="text-lg font-bold text-ink dark:text-snow">
                    Sécurité en peloton et contact d&apos;urgence (ICE)
                  </h3>
                </div>
                <p className="mt-1 text-xs text-ink-3 dark:text-snow-3 leading-relaxed">
                  En cas d&apos;incident sur la route, ces informations permettent aux capitaines de route
                  d&apos;avertir immédiatement vos proches et les services de secours.
                </p>
              </div>
              {!isEditingEmergency && (
                <button
                  type="button"
                  onClick={() => setIsEditingEmergency(true)}
                  className="shrink-0 px-3.5 py-1.5 min-h-[44px] inline-flex items-center justify-center rounded-md border border-line text-xs font-semibold text-ink hover:bg-paper dark:border-night-line dark:text-snow dark:hover:bg-night-3 transition-colors"
                >
                  Modifier
                </button>
              )}
            </div>

            {!hasIce && !isEditingEmergency && (
              <div className="rounded-lg border border-ambre/40 bg-ambre/70 dark:border-ambre/60 dark:bg-ambre-ink/30 p-4 text-xs text-ambre-ink dark:text-ambre flex items-start gap-3">
                <ClockIcon className="h-5 w-5 text-ambre-ink dark:text-ambre shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold">Aucun contact ICE renseigné</p>
                  <p className="text-ambre-ink dark:text-ambre leading-relaxed">
                    Pour la sécurité de tous lors des sorties club, merci de renseigner une personne à contacter
                    en cas d&apos;urgence ainsi que votre numéro de GSM.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsEditingEmergency(true)}
                    className="mt-2 inline-flex items-center text-xs font-bold text-brand-strong dark:text-brand-soft underline hover:text-brand-strong"
                  >
                    Renseigner mes coordonnées d&apos;urgence maintenant &rarr;
                  </button>
                </div>
              </div>
            )}

            {isEditingEmergency ? (
              <form onSubmit={handleSaveEmergency} className="space-y-4 pt-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="profile-field-phone" className="block text-xs font-semibold text-ink-2 dark:text-snow-2 mb-1">
                      Votre GSM personnel
                    </label>
                    <input
                      id="profile-field-phone"
                      type="tel"
                      value={emergencyForm.phone}
                      onChange={(e) => setEmergencyForm({ ...emergencyForm, phone: e.target.value })}
                      placeholder="+32 470 12 34 56"
                      className="w-full rounded-md border border-line dark:border-night-line dark:bg-night px-3 py-2 text-xs text-ink dark:text-snow placeholder:text-ink-3 dark:placeholder:text-snow-3 focus:border-brand focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label htmlFor="profile-field-licence" className="block text-xs font-semibold text-ink-2 dark:text-snow-2 mb-1">
                      Licence FFBC
                    </label>
                    <input
                      id="profile-field-licence"
                      type="text"
                      value={emergencyForm.ffbcLicenseNumber}
                      onChange={(e) => setEmergencyForm({ ...emergencyForm, ffbcLicenseNumber: e.target.value })}
                      placeholder="ex. : 2026-B-12345"
                      className="w-full rounded-md border border-line dark:border-night-line dark:bg-night px-3 py-2 text-xs text-ink dark:text-snow placeholder:text-ink-3 dark:placeholder:text-snow-3 focus:border-brand focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label htmlFor="profile-field-group" className="block text-xs font-semibold text-ink-2 dark:text-snow-2 mb-1">
                      Allure de peloton préférée
                    </label>
                    <Select
                      id="profile-field-group"
                      value={emergencyForm.preferredGroup}
                      onChange={(e) =>
                        setEmergencyForm({
                          ...emergencyForm,
                          preferredGroup: e.target.value as CyclingGroup,
                        })
                      }
                      className="w-full rounded-md border border-line dark:border-night-line bg-white dark:bg-night px-3 py-2 text-xs text-ink dark:text-snow focus:border-brand focus:outline-hidden"
                    >
                      {PACE_GROUPS.map((g) => (
                        <option key={g.id} value={g.id}>
                          {groupFullName(g.id)} ({g.speed})
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                  <div className="sm:col-span-1">
                    <label htmlFor="profile-field-ice" className="block text-xs font-semibold text-ink-2 dark:text-snow-2 mb-1">
                      Nom du contact ICE *
                    </label>
                    <input
                      id="profile-field-ice"
                      type="text"
                      required
                      value={emergencyForm.iceContactName}
                      onChange={(e) => setEmergencyForm({ ...emergencyForm, iceContactName: e.target.value })}
                      placeholder="ex. : Marie Dupont"
                      className="w-full rounded-md border border-line dark:border-night-line dark:bg-night px-3 py-2 text-xs text-ink dark:text-snow placeholder:text-ink-3 dark:placeholder:text-snow-3 focus:border-brand focus:outline-hidden"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label htmlFor="profile-field-icePhone" className="block text-xs font-semibold text-ink-2 dark:text-snow-2 mb-1">
                      Téléphone ICE *
                    </label>
                    <input
                      id="profile-field-icePhone"
                      type="tel"
                      required
                      value={emergencyForm.iceContactPhone}
                      onChange={(e) => setEmergencyForm({ ...emergencyForm, iceContactPhone: e.target.value })}
                      placeholder="+32 470 98 76 54"
                      className="w-full rounded-md border border-line dark:border-night-line dark:bg-night px-3 py-2 text-xs text-ink dark:text-snow placeholder:text-ink-3 dark:placeholder:text-snow-3 focus:border-brand focus:outline-hidden"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label htmlFor="profile-field-iceRelationship" className="block text-xs font-semibold text-ink-2 dark:text-snow-2 mb-1">
                      Lien de parenté
                    </label>
                    <input
                      id="profile-field-iceRelationship"
                      type="text"
                      value={emergencyForm.iceRelationship}
                      onChange={(e) => setEmergencyForm({ ...emergencyForm, iceRelationship: e.target.value })}
                      placeholder="Conjointe, Parent, etc."
                      className="w-full rounded-md border border-line dark:border-night-line dark:bg-night px-3 py-2 text-xs text-ink dark:text-snow placeholder:text-ink-3 dark:placeholder:text-snow-3 focus:border-brand focus:outline-hidden"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2.5 pt-4 border-t border-paper-2 dark:border-night-line">
                  <button
                    type="button"
                    onClick={() => setIsEditingEmergency(false)}
                    disabled={isSavingEmergency}
                    className="px-4 py-2 min-h-[44px] inline-flex items-center justify-center text-xs font-semibold uppercase tracking-wider text-ink-2 dark:text-snow-2 hover:bg-paper-2 dark:hover:bg-night-3 rounded-md transition-colors"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingEmergency}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2 min-h-[44px] bg-brand hover:bg-brand-strong text-white text-xs font-semibold uppercase tracking-wider rounded-md shadow-xs transition-colors disabled:opacity-50"
                  >
                    {isSavingEmergency && <ArrowPathIcon className="h-4 w-4 animate-spin" />}
                    <span>{isSavingEmergency ? 'Enregistrement...' : 'Valider'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="divide-y divide-paper-2 dark:divide-night-line text-xs sm:text-sm">
                <div className="flex items-center justify-between py-3">
                  <span className="text-ink-3 dark:text-snow-3">Contact ICE</span>
                  <span className="font-semibold text-ink dark:text-snow">
                    {profileData?.iceContactName || '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-3">
                  <span className="text-ink-3 dark:text-snow-3">Téléphone d&apos;urgence</span>
                  <span className="font-narrow font-semibold text-ink dark:text-snow tabular-nums">
                    {profileData?.iceContactPhone ? (
                      <a href={`tel:${profileData.iceContactPhone}`} className="text-brand-strong dark:text-brand-soft hover:underline">
                        {profileData.iceContactPhone}
                      </a>
                    ) : (
                      '—'
                    )}
                  </span>
                </div>
                <div className="flex items-center justify-between py-3">
                  <span className="text-ink-3 dark:text-snow-3">Lien de parenté</span>
                  <span className="text-ink dark:text-snow">{profileData?.iceRelationship || '—'}</span>
                </div>
              </div>
            )}
          </div>

          <ChangePasswordCard email={user.email} />

          {/* Only inside the installed app, once the stored choice is known (docs/pwa.md « Mon tableau »). */}
          {isApp && profileData && <AppDashboardSettings stored={profileData.appDashboard} />}

          {/* Web push opt-in: renders nothing until the VAPID keys are set (docs/pwa.md « Notifications »). */}
          <PushSettings />

          <div className="rounded-md bg-paper-2 dark:bg-night-3 p-4 text-xs text-ink-3 dark:text-snow-3 leading-relaxed">
            Pour modifier votre adresse e-mail ou vos informations d&apos;adhésion au comité, veuillez contacter le secrétariat du CC Saint-Martin Blanmont.
          </div>
        </div>
      </div>
    </div>
  );
}

