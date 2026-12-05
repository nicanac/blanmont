/**
 * Completeness of a member profile (/profile « Profil complété n/6 »): the six things the road
 * captains and the pass need, each named in the UI so the member knows what to fill in.
 */

export type ProfileField = 'photo' | 'phone' | 'ice' | 'iceRelationship' | 'licence' | 'group';

export interface ProfileCompletenessItem {
  field: ProfileField;
  /** Name shown in the checklist. */
  label: string;
  done: boolean;
}

export interface ProfileCompleteness {
  items: ProfileCompletenessItem[];
  done: number;
  total: number;
  missing: ProfileCompletenessItem[];
}

/** The six fields in the order they are listed. */
export const PROFILE_FIELD_LABEL: Record<ProfileField, string> = {
  photo: 'Photo de profil',
  phone: 'Téléphone mobile',
  ice: 'Contact d’urgence (ICE)',
  iceRelationship: 'Lien de parenté du contact ICE',
  licence: 'Licence FFBC',
  group: 'Allure de peloton',
};

const ORDER: ProfileField[] = ['photo', 'phone', 'ice', 'iceRelationship', 'licence', 'group'];

const filled = (value?: string | null): boolean => Boolean(value && value.trim());

/**
 * What is filled in. The ICE contact counts only with both its name and its phone (the pass needs
 * both); the pace group counts only once the member chose one (the form's « B » is a default).
 */
export function profileCompleteness(profile: {
  photoUrl?: string | null;
  phone?: string | null;
  iceContactName?: string | null;
  iceContactPhone?: string | null;
  iceRelationship?: string | null;
  ffbcLicenseNumber?: string | null;
  preferredGroup?: string | null;
}): ProfileCompleteness {
  const state: Record<ProfileField, boolean> = {
    photo: filled(profile.photoUrl),
    phone: filled(profile.phone),
    ice: filled(profile.iceContactName) && filled(profile.iceContactPhone),
    iceRelationship: filled(profile.iceRelationship),
    licence: filled(profile.ffbcLicenseNumber),
    group: filled(profile.preferredGroup),
  };
  const items = ORDER.map((field) => ({ field, label: PROFILE_FIELD_LABEL[field], done: state[field] }));
  const missing = items.filter((item) => !item.done);
  return { items, done: items.length - missing.length, total: items.length, missing };
}
