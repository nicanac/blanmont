'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { PHOTO_WIDTH } from '@/app/lib/cloudinary-url';
import { BLOOD_GROUPS } from '@/app/lib/blood-group';
import { MemberAvatar } from '@/app/components/ui/MemberAvatar';
import { SheetHeader } from '@/app/components/carte/SheetHeader';
import { Button, buttonVariants } from '@/app/components/ui/Button';
import { rolesLabel } from '@/app/constants/roles';
import { clubSeasonYear, formatPassDate, passValidityLabel } from '@/app/lib/member-pass';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/app/context/AuthContext';
import { loginUrlFor } from '@/app/lib/auth/safe-redirect';
import {
  getMemberProfileAction,
  getMemberPointageTagAction,
  updateMemberEmergencyAction,
} from '@/app/actions';
import { buildPointageTagUrl } from '@/app/lib/pointage-tag';
import NfcTagWriter from './NfcTagWriter';
import BadgeRevoke from './BadgeRevoke';
import { getBadgeInfoAction, markBadgeIssuedAction } from '@/app/actions/badge';
import { generateQrCodeSvg, generateQrCodeDataUrl } from '@/app/lib/qrcode';
import { Spinner } from '@/app/components/ui/Spinner';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import { PACE_GROUPS, type CyclingGroup } from '@/app/constants/cycling';
import {
  ShieldCheckIcon,
  PhoneIcon,
  CheckCircleIcon,
  ClockIcon,
  ExclamationTriangleIcon,
  ArrowsPointingOutIcon,
  ArrowDownTrayIcon,
  PencilSquareIcon,
  XMarkIcon,
  ArrowLeftIcon,
  ArrowPathIcon,
  IdentificationIcon,
  ShareIcon,
} from '@heroicons/react/24/outline';
import { BoltIcon } from '@heroicons/react/24/solid';
import { ClubCrestIcon } from '@/app/components/ui/CyclingIcons';
import { toast } from 'sonner';
import InstallAppButton from '@/app/components/pwa/InstallAppButton';
import { SITE_URL } from '@/app/constants/site';
import { Select } from '@/app/components/ui/Select';

interface MemberPassData {
  id: string;
  name: string;
  role?: string[] | string;
  email?: string;
  phone?: string;
  photoUrl?: string;
  preferredGroup?: CyclingGroup;
  cotisation2026Status?: 'paid' | 'pending' | 'exempt' | 'honorary';
  cotisation2026PaidAt?: string;
  ffbcLicenseNumber?: string;
  iceContactName?: string;
  iceContactPhone?: string;
  iceRelationship?: string;
  bloodGroup?: string;
  updatedAt?: string;
  /** Signature of the member's pointage tag (kept for offline use); absent when the server has no key. */
  pointageSig?: string;
}

const LOCAL_STORAGE_PASS_KEY = 'cc_blanmont_member_pass_cache';

const COTISATION_LABEL: Record<NonNullable<MemberPassData['cotisation2026Status']>, string> = {
  paid: 'En règle',
  honorary: 'Membre d’honneur',
  exempt: 'Non affilié',
  pending: 'En attente',
};

export default function MemberPassClient(): React.ReactElement {
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const router = useRouter();

  const { fullName: groupFullName } = useGroupLabels();
  const [memberData, setMemberData] = useState<MemberPassData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isOfflineCache, setIsOfflineCache] = useState(false);
  const [qrMode, setQrMode] = useState<'pointage' | 'ice'>('pointage');
  const [qrSvg, setQrSvg] = useState<string>('');
  const [isFullscreenQr, setIsFullscreenQr] = useState(false);
  const [isEditingData, setIsEditingData] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Edit form state
  const [editForm, setEditForm] = useState({
    phone: '',
    ffbcLicenseNumber: '',
    iceContactName: '',
    iceContactPhone: '',
    iceRelationship: '',
    bloodGroup: '',
    preferredGroup: 'B' as CyclingGroup,
  });

  // Load member data with offline cache fallback
  useEffect(() => {
    if (!isAuthLoading && !isAuthenticated) {
      router.replace(loginUrlFor('/profile/pass'));
      return;
    }

    async function loadData() {
      // First try to load from local storage cache for instant rendering
      let cachedSig: string | undefined;
      try {
        const cached = localStorage.getItem(LOCAL_STORAGE_PASS_KEY);
        if (cached) {
          const parsed = JSON.parse(cached) as MemberPassData;
          cachedSig = parsed.pointageSig;
          setMemberData(parsed);
          setEditForm({
            phone: parsed.phone || '',
            ffbcLicenseNumber: parsed.ffbcLicenseNumber || '',
            iceContactName: parsed.iceContactName || '',
            iceContactPhone: parsed.iceContactPhone || '',
            iceRelationship: parsed.iceRelationship || '',
            bloodGroup: parsed.bloodGroup || '',
            preferredGroup: parsed.preferredGroup || 'B',
          });
        }
      } catch (e) {
        console.warn('Could not read cached pass:', e);
      }

      if (user) {
        try {
          const fresh = await getMemberProfileAction();
          if (fresh) {
            // The signed pointage link: offline, the last signature seen stays valid (same member, same key).
            let pointageSig: string | undefined;
            try {
              pointageSig = (await getMemberPointageTagAction())?.sig;
            } catch {
              pointageSig = cachedSig;
            }
            const data: MemberPassData = {
              pointageSig,
              id: user.id,
              name: user.name,
              role: user.role,
              email: user.email,
              phone: fresh.phone || user.phone,
              photoUrl: fresh.photoUrl || user.avatarUrl,
              preferredGroup: fresh.preferredGroup || 'B',
              cotisation2026Status: fresh.cotisation2026Status || 'pending',
              cotisation2026PaidAt: fresh.cotisation2026PaidAt,
              ffbcLicenseNumber: fresh.ffbcLicenseNumber,
              iceContactName: fresh.iceContactName,
              iceContactPhone: fresh.iceContactPhone,
              iceRelationship: fresh.iceRelationship,
              bloodGroup: fresh.bloodGroup,
              updatedAt: fresh.updatedAt || new Date().toISOString(),
            };

            setMemberData(data);
            setIsOfflineCache(false);
            setEditForm({
              phone: data.phone || '',
              ffbcLicenseNumber: data.ffbcLicenseNumber || '',
              iceContactName: data.iceContactName || '',
              iceContactPhone: data.iceContactPhone || '',
              iceRelationship: data.iceRelationship || '',
              bloodGroup: data.bloodGroup || '',
              preferredGroup: data.preferredGroup || 'B',
            });

            // Save to localStorage for offline availability
            try {
              localStorage.setItem(LOCAL_STORAGE_PASS_KEY, JSON.stringify(data));
            } catch (err) {
              console.warn('Could not cache pass locally:', err);
            }
          }
        } catch (err) {
          console.error('Error fetching member profile:', err);
          setIsOfflineCache(true);
        } finally {
          setIsLoading(false);
        }
      } else if (!isAuthLoading) {
        setIsLoading(false);
      }
    }

    loadData();
  }, [user, isAuthenticated, isAuthLoading, router]);

  // The signed pointage link: the QR code and the NFC tag carry the same URL.
  const pointageUrl = useMemo(() => {
    if (!memberData?.pointageSig) return null;
    const origin = typeof window !== 'undefined' ? window.location.origin : SITE_URL;
    return buildPointageTagUrl(origin, memberData.id, memberData.pointageSig);
  }, [memberData]);

  // Compute QR Code payload depending on active mode
  const qrPayload = useMemo(() => {
    if (!memberData) return '';
    const origin = typeof window !== 'undefined' ? window.location.origin : SITE_URL;

    if (qrMode === 'pointage') {
      // Express check-in URL scanned by captains at ride departures. Signed when the server has a
      // key; otherwise the older unsigned link (still opens the pointage for a logged-in captain).
      return (
        pointageUrl ??
        `${origin}/admin/pointage-express?memberId=${encodeURIComponent(
          memberData.id
        )}&name=${encodeURIComponent(memberData.name)}&group=${memberData.preferredGroup || 'B'}`
      );
    } else {
      // Emergency ICE vCard scanned by first-responders or fellow riders
      return `BEGIN:VCARD
VERSION:3.0
FN:ICE - ${memberData.iceContactName || 'Contact Urgence'} (${memberData.name})
TEL;TYPE=CELL:${memberData.iceContactPhone || ''}
NOTE:Contact urgence cycliste CC Saint-Martin Blanmont. Licence FFBC: ${
        memberData.ffbcLicenseNumber || 'Non renseignee'
      }.${memberData.bloodGroup ? ` Groupe sanguin: ${memberData.bloodGroup}.` : ''} Groupe: ${groupFullName(memberData.preferredGroup || 'B')}.
END:VCARD`;
    }
  }, [memberData, qrMode, pointageUrl, groupFullName]);

  // Generate SVG QR Code
  useEffect(() => {
    if (!qrPayload) return;

    generateQrCodeSvg(qrPayload, {
      margin: 1,
      width: 240,
      color: {
        dark: '#0a0c10',
        light: '#ffffff',
      },
    })
      .then((svg) => setQrSvg(svg))
      .catch((err) => console.error('Error generating QR code SVG:', err));
  }, [qrPayload]);

  // Handle saving emergency details and license
  const handleSaveData = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setIsSaving(true);
    const toastId = toast.loading('Mise à jour de votre carte de membre...');

    try {
      await updateMemberEmergencyAction(editForm);

      setMemberData((prev) => (prev ? { ...prev, ...editForm } : null));

      // Update local storage cache
      if (memberData) {
        const updated = { ...memberData, ...editForm };
        try {
          localStorage.setItem(LOCAL_STORAGE_PASS_KEY, JSON.stringify(updated));
        } catch {
          // ignore cache errors
        }
      }

      setIsEditingData(false);
      toast.success('Carte de membre et contact ICE mis à jour.', { id: toastId });
    } catch (err: unknown) {
      const error = err as Error;
      toast.error(error.message || 'Erreur lors de l’enregistrement.', { id: toastId });
    } finally {
      setIsSaving(false);
    }
  };

  // Download QR Code as PNG image
  const handleDownloadQr = useCallback(async () => {
    if (!qrPayload || !memberData) return;
    try {
      const dataUrl = await generateQrCodeDataUrl(qrPayload, {
        margin: 2,
        width: 600,
        color: { dark: '#0a0c10', light: '#ffffff' },
      });

      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `cc-blanmont-qr-${qrMode}-${memberData.name.toLowerCase().replace(/\s+/g, '-')}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      toast.success('QR code téléchargé.');
    } catch {
      toast.error('Impossible de télécharger le QR code.');
    }
  }, [qrPayload, memberData, qrMode]);

  // Share or copy link
  const handleShare = useCallback(async () => {
    if (!memberData) return;
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Pass sécurité et carte de membre - ${memberData.name}`,
          text: `Carte officielle et contact d'urgence CC Saint-Martin Blanmont`,
          url,
        });
      } catch {
        // Share dismissed
      }
    } else {
      try {
        await navigator.clipboard.writeText(url);
        toast.success('Lien du pass copié dans le presse-papiers.');
      } catch {
        toast.error('Impossible de copier le lien.');
      }
    }
  }, [memberData]);

  if (isAuthLoading || (isLoading && !memberData)) {
    return (
      <main className="min-h-screen bg-paper dark:bg-night flex items-center justify-center p-8">
        <div className="flex flex-col items-center gap-4">
          <Spinner size="lg" />
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3">
            Chargement de votre pass officiel...
          </p>
        </div>
      </main>
    );
  }

  if (!memberData) {
    return (
      <main className="min-h-screen bg-paper dark:bg-night flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-lg border border-line dark:border-night-line bg-white dark:bg-night-2 p-6 text-center space-y-4">
          <ExclamationTriangleIcon className="h-10 w-10 text-brand mx-auto" />
          <h1 className="text-lg font-bold text-ink dark:text-snow">
            Pass membre introuvable
          </h1>
          <p className="text-xs text-ink-3 dark:text-snow-3">
            Veuillez vous reconnecter pour accéder à votre carte officielle du club.
          </p>
          <Link
            href="/login"
            className="inline-flex items-center justify-center px-4 py-2 bg-brand hover:bg-brand-strong text-white text-xs font-semibold uppercase tracking-wider rounded-md min-h-[44px]"
          >
            Se connecter
          </Link>
        </div>
      </main>
    );
  }

  const season = clubSeasonYear();
  const cotisationStatus = memberData.cotisation2026Status || 'pending';
  const hasIce = Boolean(memberData.iceContactName && memberData.iceContactPhone);
  const hasLicense = Boolean(memberData.ffbcLicenseNumber);
  const roles = rolesLabel(memberData.role);

  return (
    <main className="min-h-screen bg-paper dark:bg-night text-ink dark:text-snow pb-24">
      <SheetHeader
        sheet="Espace membre"
        title="Mon pass membre"
        description={`Votre carte officielle d’adhésion au CC Saint-Martin Blanmont pour la saison ${season} : licence FFBC, contact d’urgence (ICE) en un appel et QR code de pointage express au départ.`}
        legend={[
          { term: 'Saison', value: String(season) },
          { term: 'Cotisation', value: COTISATION_LABEL[cotisationStatus] },
          { term: 'Groupe', value: groupFullName(memberData.preferredGroup || 'B') },
        ]}
        actions={
          // SheetHeader's action-row lays these out on phones: « Mon profil » + share icon on the
          // first line, the edit action across the second. DOM order = visual order at every width.
          <>
            <Link href="/profile" className={buttonVariants({ variant: 'outline' })}>
              <ArrowLeftIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
              Mon profil
            </Link>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={handleShare}
              aria-label="Partager la carte de membre"
              className="sm:h-10 sm:w-10"
            >
              <ShareIcon className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="outline"
              leftIcon={PencilSquareIcon}
              onClick={() => setIsEditingData(true)}
            >
              Modifier mes coordonnées
            </Button>
            {isOfflineCache && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-ambre/10 text-ambre-ink border border-ambre/40 dark:bg-ambre-ink/40 dark:text-ambre dark:border-ambre/40">
                <ClockIcon className="h-3.5 w-3.5" /> Hors-Ligne
              </span>
            )}
          </>
        }
      />

      {/* Main Page Layout Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-8">
        {/* Bento Grid: Official Digital Pass (Left) & QR Code / Safety Strip (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT: Official Membership Card (Front & Details) */}
          <div className="lg:col-span-7 space-y-6">
            {/* The Official Digital Card Container */}
            <div className="relative rounded-lg border border-line dark:border-night-line bg-white dark:bg-night-2 p-6 sm:p-7 overflow-hidden">
              {/* Official Federation & Club Crest Top Band */}
              <div className="flex items-center justify-between pb-5 border-b border-paper-2 dark:border-night-line">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-md bg-brand/10 dark:bg-brand/20 text-brand flex items-center justify-center border border-brand/20 shrink-0">
                    <ClubCrestIcon className="h-6 w-6" />
                  </div>
                  <div>
                    <span className="block text-xs font-bold uppercase tracking-[0.12em] text-ink dark:text-snow">
                      CC Saint-Martin Blanmont
                    </span>
                    <span className="block text-xs text-ink-3 dark:text-snow-3">
                      Club Cyclo fondé en 1978 &bull; Affiliation FFBC
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="inline-block font-narrow tabular-nums text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-paper dark:bg-night border border-line dark:border-night-line text-ink dark:text-snow">
                    Saison {season}
                  </span>
                </div>
              </div>

              {/* Card Body: Member Photo + Identity Info */}
              <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center gap-5 sm:gap-6">
                {/* Official Member Photo */}
                <MemberAvatar
                  name={memberData.name}
                  photoUrl={memberData.photoUrl}
                  width={PHOTO_WIDTH.pass}
                  sizes="(max-width: 640px) 112px, 128px"
                  className="size-28 sm:size-32 text-3xl"
                >
                  {/* Group badge overlay */}
                  <div className="absolute bottom-1.5 left-1.5 right-1.5">
                    <span className="block w-full py-0.5 text-center text-xs font-bold uppercase tracking-wider rounded bg-black/80 text-white">
                      {groupFullName(memberData.preferredGroup || 'B')}
                    </span>
                  </div>
                </MemberAvatar>

                {/* Identity Information */}
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-full bg-brand/10 text-brand px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider">
                      {roles}
                    </span>
                    <span className="inline-flex items-center rounded-full bg-paper dark:bg-night text-ink-3 dark:text-snow-3 border border-line dark:border-night-line px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider">
                      Chastre / Blanmont
                    </span>
                  </div>

                  <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink dark:text-snow truncate">
                    {memberData.name}
                  </h2>

                  <p className="text-xs text-ink-3 dark:text-snow-3 truncate">
                    {memberData.email || 'E-mail non renseigné'}
                  </p>

                </div>
              </div>

              {/* Status Row: Cotisation 2026 & FFBC License */}
              <div className="mt-6 pt-5 border-t border-paper-2 dark:border-night-line grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                {/* Cotisation 2026 */}
                <div className="p-3.5 rounded-md bg-paper dark:bg-night border border-line dark:border-night-line space-y-1.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                    Cotisation annuelle
                  </span>
                  <div>
                    {cotisationStatus === 'paid' ? (
                      <div className="flex items-center gap-1.5 text-vert-strong dark:text-vert-vif font-bold">
                        <CheckCircleIcon className="h-4 w-4 shrink-0 text-vert dark:text-vert-vif" />
                        <span>En règle pour la saison</span>
                      </div>
                    ) : cotisationStatus === 'honorary' ? (
                      <div className="flex items-center gap-1.5 text-vert-strong dark:text-vert-vif font-bold">
                        <CheckCircleIcon className="h-4 w-4 shrink-0 text-vert dark:text-vert-vif" />
                        <span>Membre d&apos;Honneur</span>
                      </div>
                    ) : cotisationStatus === 'exempt' ? (
                      <div className="flex items-center gap-1.5 text-ink-2 dark:text-snow-2 font-bold">
                        <CheckCircleIcon className="h-4 w-4 shrink-0 text-ink-3" />
                        <span>Statut : Non affilié</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 text-ambre-ink dark:text-ambre font-bold">
                        <ClockIcon className="h-4 w-4 shrink-0 text-ambre-ink dark:text-ambre" />
                        <span>Cotisation en attente</span>
                      </div>
                    )}
                  </div>
                  {memberData.cotisation2026PaidAt && (
                    <p className="text-xs text-ink-3 dark:text-snow-3 tabular-nums">
                      Enregistrée le {formatPassDate(memberData.cotisation2026PaidAt)}
                    </p>
                  )}
                </div>

                {/* FFBC License */}
                <div className="p-3.5 rounded-md bg-paper dark:bg-night border border-line dark:border-night-line space-y-1.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                    Licence fédérale FFBC
                  </span>
                  <div>
                    {hasLicense ? (
                      <span className="font-narrow tabular-nums font-bold text-sm text-ink dark:text-snow tracking-wider select-all">
                        {memberData.ffbcLicenseNumber}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setIsEditingData(true)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                      >
                        <PencilSquareIcon className="h-3.5 w-3.5" />
                        <span>Renseigner mon n° de licence</span>
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-ink-3 dark:text-snow-3">
                    Fédération Francophone Belge du Cyclisme
                  </p>
                </div>
              </div>

              {/* Official Card Footer Security Stamp */}
              <div className="mt-5 pt-4 border-t border-paper-2 dark:border-night-line flex flex-wrap items-center justify-between text-xs text-ink-3 dark:text-snow-3 gap-2">
                <span className="inline-flex items-center gap-1 font-medium">
                  <IdentificationIcon className="h-4 w-4 text-brand" />
                  Carte de membre numérique
                </span>
                <span className="tabular-nums">{passValidityLabel(season)}</span>
              </div>
            </div>

            {/* In Case of Emergency (ICE) Safety Card */}
            <div className="rounded-lg border border-line dark:border-night-line bg-white dark:bg-night-2 p-6 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <ShieldCheckIcon className="h-5 w-5 text-brand" />
                    <h3 className="text-base font-bold text-ink dark:text-snow">
                      Sécurité en peloton et contact d&apos;urgence (ICE)
                    </h3>
                  </div>
                  <p className="text-xs text-ink-3 dark:text-snow-3 leading-relaxed">
                    Accessible aux capitaines de route, secouristes et membres du peloton en cas
                    d&apos;incident ou chute.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setIsEditingData(true)}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-line dark:border-night-line text-xs font-semibold text-ink dark:text-snow hover:bg-paper dark:hover:bg-night-3 transition-colors min-h-[44px]"
                >
                  <PencilSquareIcon className="h-3.5 w-3.5 text-brand" />
                  <span>Modifier</span>
                </button>
              </div>

              {hasIce ? (
                <div className="space-y-4">
                  {/* ICE Contact Details */}
                  <div className="rounded-md bg-paper dark:bg-night border border-line dark:border-night-line p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                        Personne à contacter (ICE)
                      </span>
                      <p className="text-sm font-bold text-ink dark:text-snow mt-0.5">
                        {memberData.iceContactName}
                      </p>
                      {memberData.iceRelationship && (
                        <p className="text-ink-3 dark:text-snow-3 mt-0.5">
                          Lien : {memberData.iceRelationship}
                        </p>
                      )}
                    </div>

                    <div className="text-left sm:text-right">
                      <span className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                        Numéro de téléphone
                      </span>
                      <p className="text-sm font-narrow font-bold text-ink dark:text-snow mt-0.5 tabular-nums select-all">
                        {memberData.iceContactPhone}
                      </p>
                      {memberData.bloodGroup && (
                        <p className="text-ink-3 dark:text-snow-3 mt-1.5">
                          Groupe sanguin : <strong className="text-ink dark:text-snow tabular-nums">{memberData.bloodGroup}</strong>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* 1-TAP DIRECT CALL BUTTON */}
                  <a
                    href={`tel:${memberData.iceContactPhone}`}
                    className="w-full inline-flex items-center justify-center gap-3 px-6 py-3.5 rounded-md bg-brand hover:bg-brand-strong active:scale-[0.99] text-white text-sm font-bold uppercase tracking-wider shadow-sm transition-all min-h-[48px]"
                  >
                    <PhoneIcon className="h-5 w-5 animate-pulse motion-reduce:animate-none" />
                    <span>Appel direct ICE : {memberData.iceContactPhone}</span>
                  </a>

                  {/* Emergency Services 112 Quick Button */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                    <a
                      href="tel:112"
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md border border-line dark:border-night-line text-xs font-semibold text-ink dark:text-snow hover:bg-paper dark:hover:bg-night-3 transition-colors min-h-[44px]"
                    >
                      <ShieldCheckIcon className="h-4 w-4 text-brand" />
                      <span>Appeler le 112 (secours européens)</span>
                    </a>

                    <span className="text-xs text-ink-3 dark:text-snow-3 text-center sm:text-right">
                      Protocole : Protéger &bull; Alerter &bull; Secourir
                    </span>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-ambre/40 bg-ambre/80 dark:border-ambre/60 dark:bg-ambre-ink/30 p-4 text-xs text-ambre-ink dark:text-ambre space-y-2">
                  <div className="flex items-center gap-2 font-bold text-ambre-ink dark:text-ambre">
                    <ExclamationTriangleIcon className="h-4 w-4 text-ambre-ink dark:text-ambre shrink-0" />
                    <span>Aucun contact ICE renseigné</span>
                  </div>
                  <p className="text-ambre-ink dark:text-ambre leading-relaxed">
                    Pour rouler en toute sérénité au sein des pelotons de Blanmont, renseignez une
                    personne de confiance à prévenir en cas de pépin mécanique ou d&apos;accident.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsEditingData(true)}
                    className="mt-2 inline-flex items-center justify-center px-4 py-2 rounded-md bg-brand hover:bg-brand-strong text-white text-xs font-semibold uppercase tracking-wider transition-colors min-h-[44px]"
                  >
                    Renseigner mon contact d&apos;urgence maintenant
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Pointage Express QR Code & Rapid Check-in */}
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-lg border border-line dark:border-night-line bg-white dark:bg-night-2 p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center justify-center h-7 w-7 rounded-md bg-brand/10 text-brand">
                    <BoltIcon className="h-4 w-4" />
                  </span>
                  <h3 className="text-base font-bold text-ink dark:text-snow">
                    Pointage express au départ
                  </h3>
                </div>

                <span className="text-xs font-narrow tabular-nums font-semibold text-ink-3 dark:text-snow-3 uppercase">
                  Lecture rapide
                </span>
              </div>

              <p className="text-xs text-ink-3 dark:text-snow-3 leading-relaxed">
                Présentez ce QR code aux capitaines de route ou organisateurs à Blanmont le samedi /
                dimanche pour enregistrer instantanément votre présence au peloton.
              </p>

              {/* QR Mode Selector Tabs */}
              <div className="grid grid-cols-2 gap-1 rounded-md bg-paper dark:bg-night p-1 border border-line dark:border-night-line">
                <button
                  type="button"
                  onClick={() => setQrMode('pointage')}
                  className={`px-3 py-2 text-xs font-semibold uppercase tracking-wider rounded transition-colors min-h-[40px] ${
                    qrMode === 'pointage'
                      ? 'bg-white dark:bg-night-2 text-brand shadow-2xs font-bold'
                      : 'text-ink-3 dark:text-snow-3 hover:text-ink dark:hover:text-snow'
                  }`}
                >
                  Pointage au départ
                </button>
                <button
                  type="button"
                  onClick={() => setQrMode('ice')}
                  className={`px-3 py-2 text-xs font-semibold uppercase tracking-wider rounded transition-colors min-h-[40px] ${
                    qrMode === 'ice'
                      ? 'bg-white dark:bg-night-2 text-brand shadow-2xs font-bold'
                      : 'text-ink-3 dark:text-snow-3 hover:text-ink dark:hover:text-snow'
                  }`}
                >
                  Fiche de secours ICE
                </button>
              </div>

              {/* The QR Code Container */}
              <div className="relative flex flex-col items-center justify-center p-6 rounded-lg bg-white border border-line text-center">
                {qrSvg ? (
                  <div
                    className="w-52 h-52 sm:w-60 sm:h-60 flex items-center justify-center cursor-pointer select-none transition-transform hover:scale-[1.02]"
                    onClick={() => setIsFullscreenQr(true)}
                    title="Cliquer pour afficher en plein écran au départ"
                    dangerouslySetInnerHTML={{ __html: qrSvg }}
                  />
                ) : (
                  <div className="w-52 h-52 flex items-center justify-center text-xs text-ink-3">
                    Génération du QR code…
                  </div>
                )}

                <div className="mt-3 text-center">
                  <span className="text-xs font-narrow tabular-nums font-bold text-ink tracking-wider uppercase">
                    {qrMode === 'pointage'
                      ? 'Pointage de la sortie du club'
                      : 'Carte de secours vCard numérique'}
                  </span>
                  <p className="text-xs text-ink-3 mt-0.5">
                    {qrMode === 'pointage'
                      ? 'Scannable avec tout smartphone ou lecteur club'
                      : 'Compose automatiquement le contact ICE'}
                  </p>
                </div>
              </div>

              {/* QR Actions: Fullscreen & Download */}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setIsFullscreenQr(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-line dark:border-night-line text-xs font-semibold text-ink dark:text-snow hover:bg-paper dark:hover:bg-night-3 transition-colors min-h-[44px]"
                >
                  <ArrowsPointingOutIcon className="h-4 w-4 text-brand" />
                  <span>Plein écran</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadQr}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-line dark:border-night-line text-xs font-semibold text-ink dark:text-snow hover:bg-paper dark:hover:bg-night-3 transition-colors min-h-[44px]"
                >
                  <ArrowDownTrayIcon className="h-4 w-4 text-brand" />
                  <span>Télécharger</span>
                </button>
              </div>

              {/* NFC tag carrying the same pointage link (Chrome Android writes it, any phone reads it) */}
              {qrMode === 'pointage' && (
                <>
                  <NfcTagWriter
                    url={pointageUrl}
                    onWritten={async () => {
                      // Count the badge as issued only if the tag carries the signature the server holds now.
                      const info = await getBadgeInfoAction();
                      if (info.success && info.badge.sig === memberData?.pointageSig) await markBadgeIssuedAction(info.badge.epoch);
                    }}
                  />
                  {pointageUrl && <BadgeRevoke onRevoked={() => window.location.reload()} />}
                </>
              )}

              {/* Offline usage hint */}
              <div className="rounded-md bg-paper dark:bg-night border border-line dark:border-night-line p-3 text-xs text-ink-3 dark:text-snow-3 leading-relaxed">
                <strong>Conseil :</strong> Ajoutez cette page à l&apos;écran d&apos;accueil de
                votre téléphone (PWA). Le pass et le QR code restent disponibles même sans réseau
                4G/5G en pleine campagne brabançonne.
                {/* Only where the browser can install the app (PWA flag on, Chromium). */}
                <InstallAppButton variant="pass" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Fullscreen QR Modal for Easy Scanning at Departure */}
      {isFullscreenQr && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 animate-in fade-in duration-200 motion-reduce:animate-none"
          onClick={() => setIsFullscreenQr(false)}
        >
          <div
            className="bg-white rounded-lg p-6 sm:p-8 max-w-sm w-full text-center space-y-4 shadow-2xl relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setIsFullscreenQr(false)}
              aria-label="Fermer le plein écran"
              className="absolute top-3 right-3 p-2 rounded-md text-ink-3 hover:text-ink hover:bg-paper transition-colors min-h-[44px] min-w-[44px] inline-flex items-center justify-center"
            >
              <XMarkIcon className="h-6 w-6" />
            </button>

            <div>
              <span className="text-xs font-bold uppercase tracking-[0.1em] text-brand">
                CC Saint-Martin Blanmont
              </span>
              <h2 className="text-lg font-bold text-ink mt-0.5">
                {qrMode === 'pointage' ? 'Pointage express au départ' : 'Fiche d’urgence ICE'}
              </h2>
              <p className="text-xs text-ink-3 mt-1">{memberData.name}</p>
            </div>

            <div className="p-4 bg-white rounded-md border border-line flex items-center justify-center">
              <div
                className="w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center"
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
            </div>

            <p className="text-xs text-ink-3">
              Luminosité maximale recommandée pour le scan en extérieur.
            </p>

            <button
              type="button"
              onClick={() => setIsFullscreenQr(false)}
              className="w-full py-2.5 bg-ink text-white text-xs font-bold uppercase tracking-wider rounded-md hover:bg-night-line transition-colors min-h-[44px]"
            >
              Fermer
            </button>
          </div>
        </div>
      )}

      {/* Edit Data Modal */}
      {isEditingData && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 animate-in fade-in duration-200 motion-reduce:animate-none"
        >
          <div className="bg-white dark:bg-night-2 rounded-lg border border-line dark:border-night-line max-w-lg w-full p-6 space-y-5 shadow-2xl overflow-y-auto max-h-[90vh]">
            <div className="flex items-center justify-between border-b border-paper-2 dark:border-night-line pb-3">
              <h2 className="text-base font-bold text-ink dark:text-snow">
                Mettre à jour ma carte et mes coordonnées
              </h2>
              <button
                type="button"
                onClick={() => setIsEditingData(false)}
                aria-label="Fermer la fenêtre d'édition"
                className="p-1.5 rounded-md text-ink-3 hover:text-ink dark:hover:text-white transition-colors min-h-[44px] min-w-[44px] inline-flex items-center justify-center"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveData} className="space-y-4 text-xs">
              {/* Phone and FFBC License */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-ink-2 dark:text-snow-2 mb-1">
                    Mon GSM Personnel
                  </label>
                  <input
                    type="tel"
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    placeholder="+32 470 12 34 56"
                    className="w-full rounded-md border border-line dark:border-night-line dark:bg-night px-3 py-2 text-ink dark:text-snow focus:border-brand focus:outline-hidden min-h-[44px]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-ink-2 dark:text-snow-2 mb-1">
                    N° de Licence FFBC
                  </label>
                  <input
                    type="text"
                    value={editForm.ffbcLicenseNumber}
                    onChange={(e) =>
                      setEditForm({ ...editForm, ffbcLicenseNumber: e.target.value })
                    }
                    placeholder="ex. : 2026-B-12345"
                    className="w-full rounded-md border border-line dark:border-night-line dark:bg-night px-3 py-2 text-ink dark:text-snow focus:border-brand focus:outline-hidden min-h-[44px]"
                  />
                </div>
              </div>

              {/* Speed Group */}
              <div>
                <label className="block font-bold text-ink-2 dark:text-snow-2 mb-1">
                  Allure de peloton préférée
                </label>
                <Select
                  value={editForm.preferredGroup}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      preferredGroup: e.target.value as CyclingGroup,
                    })
                  }
                  className="w-full rounded-md border border-line dark:border-night-line bg-white dark:bg-night px-3 py-2 text-ink dark:text-snow focus:border-brand focus:outline-hidden min-h-[44px]"
                >
                  {PACE_GROUPS.map((g) => (
                    <option key={g.id} value={g.id}>
                      {groupFullName(g.id)} ({g.speed})
                    </option>
                  ))}
                </Select>
              </div>

              {/* ICE Contact Info */}
              <div className="pt-2 border-t border-paper-2 dark:border-night-line space-y-3">
                <span className="block font-bold uppercase tracking-wider text-brand">
                  Contact d&apos;urgence (ICE)
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-ink-2 dark:text-snow-2 mb-1">
                      Nom du contact ICE *
                    </label>
                    <input
                      type="text"
                      required
                      value={editForm.iceContactName}
                      onChange={(e) =>
                        setEditForm({ ...editForm, iceContactName: e.target.value })
                      }
                      placeholder="ex. : Marie Dupont"
                      className="w-full rounded-md border border-line dark:border-night-line dark:bg-night px-3 py-2 text-ink dark:text-snow focus:border-brand focus:outline-hidden min-h-[44px]"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-ink-2 dark:text-snow-2 mb-1">
                      Téléphone ICE *
                    </label>
                    <input
                      type="tel"
                      required
                      value={editForm.iceContactPhone}
                      onChange={(e) =>
                        setEditForm({ ...editForm, iceContactPhone: e.target.value })
                      }
                      placeholder="+32 470 98 76 54"
                      className="w-full rounded-md border border-line dark:border-night-line dark:bg-night px-3 py-2 text-ink dark:text-snow focus:border-brand focus:outline-hidden min-h-[44px]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-ink-2 dark:text-snow-2 mb-1">
                    Lien de parenté / relation
                  </label>
                  <input
                    type="text"
                    value={editForm.iceRelationship}
                    onChange={(e) =>
                      setEditForm({ ...editForm, iceRelationship: e.target.value })
                    }
                    placeholder="Conjoint(e), Parent, Ami(e), etc."
                    className="w-full rounded-md border border-line dark:border-night-line dark:bg-night px-3 py-2 text-ink dark:text-snow focus:border-brand focus:outline-hidden min-h-[44px]"
                  />
                </div>

                <div>
                  <label htmlFor="pass-blood-group" className="block font-bold text-ink-2 dark:text-snow-2 mb-1">
                    Groupe sanguin (facultatif)
                  </label>
                  <Select
                    id="pass-blood-group"
                    value={editForm.bloodGroup}
                    onChange={(e) => setEditForm({ ...editForm, bloodGroup: e.target.value })}
                    className="w-full rounded-md border border-line dark:border-night-line dark:bg-night px-3 py-2 text-ink dark:text-snow focus:border-brand focus:outline-hidden min-h-[44px]"
                  >
                    <option value="">Non renseigné</option>
                    {BLOOD_GROUPS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </Select>
                  <p className="mt-1 text-legend text-ink-3 dark:text-snow-3">
                    Utile aux secours en cas d’accident. Visible sur votre pass et dans le QR code ICE, jamais publié.
                  </p>
                </div>
              </div>

              {/* Form Buttons */}
              <div className="flex justify-end gap-2.5 pt-4 border-t border-paper-2 dark:border-night-line">
                <button
                  type="button"
                  onClick={() => setIsEditingData(false)}
                  disabled={isSaving}
                  className="px-4 py-2 min-h-[44px] inline-flex items-center justify-center font-semibold text-ink-2 dark:text-snow-2 hover:bg-paper dark:hover:bg-night-3 rounded-md transition-colors"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2 min-h-[44px] bg-brand hover:bg-brand-strong text-white font-bold uppercase tracking-wider rounded-md shadow-xs transition-colors disabled:opacity-50"
                >
                  {isSaving && <ArrowPathIcon className="h-4 w-4 animate-spin" />}
                  <span>{isSaving ? 'Enregistrement...' : 'Enregistrer'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
