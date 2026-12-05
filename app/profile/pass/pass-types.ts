import type { CyclingGroup } from '@/app/constants/cycling';

/** The member pass as the page shows it (also the offline cache in localStorage). */
export interface MemberPassData {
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

export type CotisationStatus = NonNullable<MemberPassData['cotisation2026Status']>;

export const LOCAL_STORAGE_PASS_KEY = 'cc_blanmont_member_pass_cache';

export const COTISATION_LABEL: Record<CotisationStatus, string> = {
  paid: 'En règle',
  honorary: 'Membre d’honneur',
  exempt: 'Non affilié',
  pending: 'En attente',
};

/** The fields the member edits from the pass. */
export interface PassEditForm {
  phone: string;
  ffbcLicenseNumber: string;
  iceContactName: string;
  iceContactPhone: string;
  iceRelationship: string;
  bloodGroup: string;
  preferredGroup: CyclingGroup;
}

export function editFormFrom(data: MemberPassData): PassEditForm {
  return {
    phone: data.phone || '',
    ffbcLicenseNumber: data.ffbcLicenseNumber || '',
    iceContactName: data.iceContactName || '',
    iceContactPhone: data.iceContactPhone || '',
    iceRelationship: data.iceRelationship || '',
    bloodGroup: data.bloodGroup || '',
    preferredGroup: data.preferredGroup || 'B',
  };
}
