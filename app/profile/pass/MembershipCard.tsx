import React from 'react';
import { CheckCircleIcon, ClockIcon, IdentificationIcon, PencilSquareIcon } from '@heroicons/react/24/outline';
import { PHOTO_WIDTH } from '@/app/lib/cloudinary-url';
import { MemberAvatar } from '@/app/components/ui/MemberAvatar';
import { ClubCrestIcon } from '@/app/components/ui/CyclingIcons';
import { cotisationValidity, formatPassDate, passValidityLabel, type CotisationState } from '@/app/lib/member-pass';
import type { MemberPassData } from './pass-types';

/** The official membership card: club band, photo and identity, cotisation and FFBC licence, validity. */
export default function MembershipCard({
  memberData,
  season,
  roles,
  groupName,
  cotisation,
  hasLicense,
  onEdit,
}: {
  memberData: MemberPassData;
  season: number;
  roles: string;
  groupName: string;
  cotisation: CotisationState;
  hasLicense: boolean;
  onEdit: () => void;
}): React.ReactElement {
  return (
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
              {groupName}
            </span>
          </div>
        </MemberAvatar>

        {/* Identity Information */}
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-brand/10 text-brand-strong dark:text-brand-soft px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider">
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
            {cotisation === 'a-jour' ? (
              <div className="flex items-center gap-1.5 text-vert-strong dark:text-vert-vif font-bold">
                <CheckCircleIcon className="h-4 w-4 shrink-0 text-vert dark:text-vert-vif" />
                <span>En règle pour la saison</span>
              </div>
            ) : cotisation === 'honneur' ? (
              <div className="flex items-center gap-1.5 text-vert-strong dark:text-vert-vif font-bold">
                <CheckCircleIcon className="h-4 w-4 shrink-0 text-vert dark:text-vert-vif" />
                <span>Membre d&apos;Honneur</span>
              </div>
            ) : cotisation === 'non-affilie' ? (
              <div className="flex items-center gap-1.5 text-ink-2 dark:text-snow-2 font-bold">
                <CheckCircleIcon className="h-4 w-4 shrink-0 text-ink-3" />
                <span>Statut : Non affilié</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-ambre-ink dark:text-ambre font-bold">
                <ClockIcon className="h-4 w-4 shrink-0 text-ambre-ink dark:text-ambre" />
                <span>{cotisation === 'expiree' ? 'Cotisation expirée' : 'Cotisation en attente'}</span>
              </div>
            )}
          </div>
          {cotisation === 'expiree' && (
            <p className="text-xs text-ink-3 dark:text-snow-3 tabular-nums">
              {cotisationValidity(cotisation, memberData.cotisation2026PaidAt, season)}
            </p>
          )}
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
                onClick={onEdit}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-strong dark:text-brand-soft hover:underline"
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
        <span className="tabular-nums">
          {cotisation === 'expiree' ? `À renouveler pour ${season}` : passValidityLabel(season)}
        </span>
      </div>
    </div>
  );
}
