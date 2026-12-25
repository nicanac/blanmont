'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { SheetHeader } from '@/app/components/carte/SheetHeader';
import { Button, buttonVariants } from '@/app/components/ui/Button';
import { rolesLabel } from '@/app/constants/roles';
import { clubSeasonYear, memberCotisationState } from '@/app/lib/member-pass';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/app/context/AuthContext';
import { loginUrlFor } from '@/app/lib/auth/safe-redirect';
import {
  getMemberProfileAction as serverGetMemberProfileAction,
  getMemberPointageTagAction as serverGetMemberPointageTagAction,
  updateMemberEmergencyAction as serverUpdateMemberEmergencyAction,
} from '@/app/actions';
import { buildPointageTagUrl } from '@/app/lib/pointage-tag';
import { generateQrCodeSvg, generateQrCodeDataUrl } from '@/app/lib/qrcode';
import { Spinner } from '@/app/components/ui/Spinner';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import {
  ClockIcon,
  ExclamationTriangleIcon,
  PencilSquareIcon,
  ArrowLeftIcon,
  ShareIcon,
} from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import { SITE_URL } from '@/app/constants/site';
import { isStaleActionError, showStaleVersionToast } from '@/app/lib/stale-action';
import { readCachedPass, writeCachedPass } from '@/app/lib/member-pass-cache';
import {
  COTISATION_LABEL,
  editFormFrom,
  type MemberPassData,
  type PassEditForm,
} from './pass-types';
import MembershipCard from './MembershipCard';
import IceCard from './IceCard';
import QrPanel, { type QrMode } from './QrPanel';
import FullscreenQr from './FullscreenQr';
import EditPassDialog from './EditPassDialog';
import { viaPractice } from '@/app/lib/brevet/gate';

// The practice of « Le Brevet » answers these itself (docs/brevet.md).
const getMemberProfileAction = viaPractice('getMemberProfileAction', () => serverGetMemberProfileAction);
const getMemberPointageTagAction = viaPractice('getMemberPointageTagAction', () => serverGetMemberPointageTagAction);
const updateMemberEmergencyAction = viaPractice('updateMemberEmergencyAction', () => serverUpdateMemberEmergencyAction);

/**
 * /profile/pass: loads the member pass (offline cache first, then the server), builds the
 * pointage / ICE QR codes and lays out the card, the ICE card, the QR panel and the dialogs.
 */
export default function MemberPassClient(): React.ReactElement {
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const router = useRouter();

  const { fullName: groupFullName } = useGroupLabels();
  const [memberData, setMemberData] = useState<MemberPassData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isOfflineCache, setIsOfflineCache] = useState(false);
  const [qrMode, setQrMode] = useState<QrMode>('pointage');
  const [qrSvg, setQrSvg] = useState<string>('');
  const [isFullscreenQr, setIsFullscreenQr] = useState(false);
  const [isEditingData, setIsEditingData] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Edit form state
  const [editForm, setEditForm] = useState<PassEditForm>({
    phone: '',
    ffbcLicenseNumber: '',
    iceContactName: '',
    iceContactPhone: '',
    iceRelationship: '',
    bloodGroup: '',
    preferredGroup: 'B',
  });

  // Load member data with offline cache fallback
  useEffect(() => {
    if (!isAuthLoading && !isAuthenticated) {
      router.replace(loginUrlFor('/profile/pass'));
      return;
    }

    async function loadData() {
      // First try to load from local storage cache for instant rendering (strictly scoped to the signed-in user).
      let cachedSig: string | undefined;
      if (user) {
        // Another member's entry is dropped and a legacy one loses its health data (member-pass-cache).
        const cached = readCachedPass<MemberPassData>(user.id);
        if (cached) {
          cachedSig = cached.pointageSig;
          setMemberData(cached);
          setEditForm(editFormFrom(cached));
        }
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
            setEditForm(editFormFrom(data));

            // Offline QR/check-in cache: the blood group and the emergency contact stay in memory.
            writeCachedPass(data);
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
      const result = await updateMemberEmergencyAction(editForm);
      if (!result.success) {
        toast.error(result.error, { id: toastId });
        return;
      }

      setMemberData((prev) => (prev ? { ...prev, ...editForm } : null));

      // Update the offline cache (same filter as the first load: no health data, no ICE contact).
      if (memberData) writeCachedPass({ ...memberData, ...editForm });

      setIsEditingData(false);
      toast.success('Carte de membre et contact ICE mis à jour.', { id: toastId });
    } catch (err: unknown) {
      if (isStaleActionError(err)) {
        // The page predates the last deploy: say so (and offer the reload) instead of the raw error.
        toast.dismiss(toastId);
        showStaleVersionToast();
      } else {
        const error = err as Error;
        toast.error(error.message || 'Erreur lors de l’enregistrement.', { id: toastId });
      }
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
      <div className="min-h-screen bg-paper dark:bg-night flex items-center justify-center p-8">
        <div className="flex flex-col items-center gap-4">
          <Spinner size="lg" />
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3">
            Chargement de votre pass officiel...
          </p>
        </div>
      </div>
    );
  }

  if (!memberData) {
    return (
      <div className="min-h-screen bg-paper dark:bg-night flex items-center justify-center p-6">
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
      </div>
    );
  }

  const season = clubSeasonYear();
  const cotisation = memberCotisationState(memberData, season);
  const hasIce = Boolean(memberData.iceContactName && memberData.iceContactPhone);
  const hasLicense = Boolean(memberData.ffbcLicenseNumber);
  const roles = rolesLabel(memberData.role);

  return (
    <div className="min-h-screen bg-paper dark:bg-night text-ink dark:text-snow pb-24">
      <SheetHeader
        sheet="Espace membre"
        title="Mon pass membre"
        description={`Votre carte officielle d’adhésion au CC Saint-Martin Blanmont pour la saison ${season} : licence FFBC, contact d’urgence (ICE) en un appel et QR code de pointage express au départ.`}
        legend={[
          { term: 'Saison', value: String(season) },
          { term: 'Cotisation', value: COTISATION_LABEL[cotisation] },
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
            <MembershipCard
              memberData={memberData}
              season={season}
              roles={roles}
              groupName={groupFullName(memberData.preferredGroup || 'B')}
              cotisation={cotisation}
              hasLicense={hasLicense}
              onEdit={() => setIsEditingData(true)}
            />
            <IceCard memberData={memberData} hasIce={hasIce} onEdit={() => setIsEditingData(true)} />
          </div>

          {/* RIGHT: Pointage Express QR Code & Rapid Check-in */}
          <div className="lg:col-span-5 space-y-6">
            <QrPanel
              qrMode={qrMode}
              setQrMode={setQrMode}
              qrSvg={qrSvg}
              pointageUrl={pointageUrl}
              pointageSig={memberData.pointageSig}
              onFullscreen={() => setIsFullscreenQr(true)}
              onDownload={handleDownloadQr}
            />
          </div>
        </div>
      </div>

      {/* Fullscreen QR Modal for Easy Scanning at Departure */}
      {isFullscreenQr && (
        <FullscreenQr
          qrMode={qrMode}
          qrSvg={qrSvg}
          memberName={memberData.name}
          onClose={() => setIsFullscreenQr(false)}
        />
      )}

      {/* Edit Data Modal */}
      {isEditingData && (
        <EditPassDialog
          editForm={editForm}
          onChange={(patch) => setEditForm((prev) => ({ ...prev, ...patch }))}
          onSubmit={handleSaveData}
          onClose={() => setIsEditingData(false)}
          isSaving={isSaving}
          groupFullName={groupFullName}
        />
      )}
    </div>
  );
}
