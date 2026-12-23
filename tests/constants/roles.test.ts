import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  primaryRoleLabel,
  hasClubRole,
  toggleClubRole,
  isStandardClubRole,
  extractCustomRoles,
  normalizeRoles,
  CLUB_ROLES,
  isAdminRole,
  checkIsAdmin,
  ADMIN_ROLES,
  getAdminEmails,
  uniqueRoles,
  foldRole,
  roleRank,
  memberRoleRank,
  sortMembersByRole,
} from '@/app/constants/roles';

describe('roles constants & utils', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('identifies Capitaine de Route correctly with synonyms and variations', () => {
    expect(hasClubRole(['Capitaine de Route'], 'Capitaine de Route')).toBe(true);
    expect(hasClubRole(['capitaine'], 'Capitaine de Route')).toBe(true);
    expect(hasClubRole(['Capitaine'], 'Capitaine de Route')).toBe(true);
    expect(hasClubRole(['Road Captain'], 'Capitaine de Route')).toBe(true);
    expect(hasClubRole(['Member'], 'Capitaine de Route')).toBe(false);
  });

  it('identifies Président with and without accents', () => {
    expect(hasClubRole(['Président'], 'Président')).toBe(true);
    expect(hasClubRole(['President'], 'Président')).toBe(true);
    expect(hasClubRole(['président'], 'Président')).toBe(true);
  });

  it('identifies Trésorier and Secrétaire with English synonyms', () => {
    expect(hasClubRole(['Treasurer'], 'Trésorier')).toBe(true);
    expect(hasClubRole(['Trésorier'], 'Trésorier')).toBe(true);
    expect(hasClubRole(['Secretary'], 'Secrétaire')).toBe(true);
    expect(hasClubRole(['Secrétaire'], 'Secrétaire')).toBe(true);
  });

  it('toggles standard role on and off cleanly without duplicates', () => {
    const initial = ['Member', 'Traceur'];
    const withCaptain = toggleClubRole(initial, 'Capitaine de Route', true);
    expect(withCaptain).toContain('Capitaine de Route');
    expect(withCaptain).toContain('Traceur');
    expect(withCaptain).toContain('Member');

    const withoutCaptain = toggleClubRole(withCaptain, 'Capitaine de Route', false);
    expect(withoutCaptain).not.toContain('Capitaine de Route');
    expect(withoutCaptain).toContain('Traceur');
  });

  it('removes duplicate synonyms when toggling a role on or off', () => {
    // If a member had both "Trésorier" and "Treasurer"
    const messy = ['Trésorier', 'Treasurer', 'Admin'];
    const updated = toggleClubRole(messy, 'Trésorier', true);
    // Should contain only one canonical key 'Trésorier'
    expect(updated.filter((r) => r.toLowerCase().includes('trés') || r.toLowerCase().includes('trea'))).toEqual(['Trésorier']);
    expect(updated).toContain('Admin');

    const removed = toggleClubRole(updated, 'Trésorier', false);
    expect(removed).toEqual(['Admin']);
  });

  it('distinguishes standard club roles from custom specialties', () => {
    expect(isStandardClubRole('Capitaine de Route')).toBe(true);
    expect(isStandardClubRole('capitaine')).toBe(true);
    expect(isStandardClubRole('Admin')).toBe(true);
    expect(isStandardClubRole('Président')).toBe(true);
    expect(isStandardClubRole('Member')).toBe(true);

    expect(isStandardClubRole('Traceur')).toBe(false);
    expect(isStandardClubRole('Resp. Calendrier')).toBe(false);
    expect(isStandardClubRole('Resp. maillots')).toBe(false);
  });

  it('keeps a specialty that contains a standard name as a custom role (Membre du comité is not Membre)', () => {
    expect(isStandardClubRole('Membre du comité')).toBe(false);
    expect(isStandardClubRole('Vice-Président')).toBe(false);
    expect(isStandardClubRole('Membre')).toBe(true);
    expect(extractCustomRoles(['Member', 'Membre du comité', 'Vice-Président'])).toEqual(['Membre du comité', 'Vice-Président']);
    // The Member card is not lit by the specialty, and switching Member off keeps it.
    expect(hasClubRole(['Membre du comité'], 'Member')).toBe(false);
    expect(toggleClubRole(['Member', 'Membre du comité'], 'Member', false)).toEqual(['Membre du comité']);
  });

  it('extracts custom roles correctly from mixed array', () => {
    const roles = ['Member', 'Admin', 'Traceur', 'Resp. Calendrier'];
    const custom = extractCustomRoles(roles);
    expect(custom).toEqual(['Traceur', 'Resp. Calendrier']);
  });

  it('normalizes roles and defines CLUB_ROLES constant', () => {
    expect(CLUB_ROLES.length).toBeGreaterThan(0);
    expect(normalizeRoles(['  capitaine ', ' Membre '])).toEqual(['capitaine', 'Membre']);
    expect(normalizeRoles(' Admin ')).toEqual(['Admin']);
    expect(normalizeRoles(null)).toEqual([]);
  });

  it('correctly identifies admin roles with isAdminRole', () => {
    expect(isAdminRole('Admin')).toBe(true);
    expect(isAdminRole('admin')).toBe(true);
    expect(isAdminRole('Administrateur')).toBe(true);
    expect(isAdminRole('administrateur')).toBe(true);
    expect(isAdminRole('Président')).toBe(true);
    expect(isAdminRole('president')).toBe(true);
    expect(isAdminRole('webmaster')).toBe(true);
    expect(isAdminRole('WebMaster')).toBe(true);
    expect(isAdminRole('Admin / WebMaster')).toBe(true);

    // The Vice-Président keeps every right of the Président.
    expect(isAdminRole('Vice-Président')).toBe(true);
    expect(isAdminRole('vice president')).toBe(true);

    // A name that only contains an admin title, or a piece of one, gives no admin rights.
    expect(isAdminRole('Aide administratif')).toBe(false);
    expect(isAdminRole('web')).toBe(false);

    expect(isAdminRole('Member')).toBe(false);
    expect(isAdminRole('Capitaine de Route')).toBe(false);
    expect(isAdminRole('Trésorier')).toBe(false);
    expect(isAdminRole('Secrétaire')).toBe(false);
    expect(isAdminRole('Traceur')).toBe(false);
  });

  it('verifies checkIsAdmin with role, email, and negative cases', () => {
    expect(checkIsAdmin({ role: ['Admin'] })).toBe(true);
    expect(checkIsAdmin({ role: ['Président'] })).toBe(true);
    expect(checkIsAdmin({ role: ['president'] })).toBe(true);
    expect(checkIsAdmin({ role: ['webmaster'] })).toBe(true);
    vi.stubEnv('ADMIN_EMAILS', 'admin@blanmont.be, President@Blanmont.be');
    expect(checkIsAdmin({ email: 'admin@blanmont.be' })).toBe(true);
    expect(checkIsAdmin({ email: ' president@blanmont.be ' })).toBe(true);
    expect(checkIsAdmin({ email: 'someone@example.com' })).toBe(false);
    expect(checkIsAdmin({ role: ['Member'], isAdmin: true })).toBe(true);

    expect(checkIsAdmin({ role: ['Member'], email: 'member@blanmont.be' })).toBe(false);
    expect(checkIsAdmin(null)).toBe(false);
    expect(checkIsAdmin(undefined)).toBe(false);
  });

  it('derives ADMIN_ROLES from CLUB_ROLES and verifies ADMIN_EMAILS', () => {
    expect(ADMIN_ROLES.length).toBeGreaterThan(0);
    expect(ADMIN_ROLES).toContain('Admin');
    expect(ADMIN_ROLES).toContain('Président');
  });

  it('reads admin e-mails from the ADMIN_EMAILS env var only', () => {
    vi.stubEnv('ADMIN_EMAILS', '');
    expect(getAdminEmails()).toEqual([]);
    expect(checkIsAdmin({ email: 'admin@blanmont.be' })).toBe(false);

    vi.stubEnv('ADMIN_EMAILS', ' A@x.be ,, b@y.be ');
    expect(getAdminEmails()).toEqual(['a@x.be', 'b@y.be']);
  });

  describe('uniqueRoles (#262 double badge)', () => {
    it('drops a repeated role, keeping the first spelling', () => {
      // Christian M.'s stored roles on production.
      expect(
        uniqueRoles(['Member', 'Capitaine de Route', 'Membre du comité', 'Membre du comité', 'Admin'])
      ).toEqual(['Member', 'Capitaine de Route', 'Membre du comité', 'Admin']);
      expect(uniqueRoles(['Membre du comité', ' membre du COMITE ', 'Membre-du-comité'])).toEqual([
        'Membre du comité',
      ]);
    });

    it('folds the other names of a standard role into the first one stored', () => {
      expect(uniqueRoles(['Trésorier', 'Member', 'Treasurer'])).toEqual(['Trésorier', 'Member']);
      expect(uniqueRoles(['President', 'Président'])).toEqual(['President']);
      expect(uniqueRoles(['Secrétaire', 'secretary', 'Secretaire'])).toEqual(['Secrétaire']);
      expect(uniqueRoles(['Capitaine de Route', 'Road Captain', 'capitaine'])).toEqual(['Capitaine de Route']);
      expect(uniqueRoles(['Admin', 'Administrateur'])).toEqual(['Admin']);
    });

    it('keeps roles that only contain a standard name, and the WebMaster title', () => {
      expect(uniqueRoles(['Président', 'Vice Président', 'Vice-Président'])).toEqual(['Président', 'Vice Président']);
      expect(uniqueRoles(['Member', 'Membre du comité'])).toEqual(['Member', 'Membre du comité']);
      expect(uniqueRoles(['Admin', 'WebMaster', 'Member'])).toEqual(['Admin', 'WebMaster', 'Member']);
      expect(uniqueRoles(['Traceur', 'Resp. maillots', 'Resp maillots'])).toEqual(['Traceur', 'Resp. maillots']);
    });

    it('accepts a single role, nothing, and blank entries', () => {
      expect(uniqueRoles('Trésorier')).toEqual(['Trésorier']);
      expect(uniqueRoles(undefined)).toEqual([]);
      expect(uniqueRoles(['', '  ', 'Member'])).toEqual(['Member']);
    });

    it('folds case, accents, hyphens and spaces for comparison', () => {
      expect(foldRole('  Vice-Président ')).toBe('vice president');
      expect(foldRole('Resp.  Maillots')).toBe('resp maillots');
    });

    it('shows one custom-role chip per role in the admin selector', () => {
      expect(extractCustomRoles(['Traceur', 'Admin', 'traceur', 'Resp. maillots'])).toEqual([
        'Traceur',
        'Resp. maillots',
      ]);
    });
  });

  describe('role importance order (members page)', () => {
    it('ranks titles: président, vice-président, trésorier, secrétaire, admin, capitaine, comité, others', () => {
      const ranked = [
        'Président',
        'Vice-Président',
        'Trésorier',
        'Secrétaire',
        'Admin',
        'Capitaine de Route',
        'Membre du comité',
        'Traceur',
      ].map(roleRank);
      expect(ranked).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    });

    it('does not mistake a vice-président for the président, and accepts spelling variants', () => {
      expect(roleRank('vice president')).toBe(1);
      expect(roleRank('President')).toBe(0);
      expect(roleRank('Treasurer')).toBe(2);
      expect(roleRank('WebMaster')).toBe(4);
    });

    it('uses the best role of a member, and puts role-less members last', () => {
      expect(memberRoleRank(['Resp. maillots', 'Capitaine de Route'])).toBe(5);
      expect(memberRoleRank(['Traceur', 'Admin', 'Capitaine de Route'])).toBe(4);
      expect(memberRoleRank('Président')).toBe(0);
      expect(memberRoleRank([])).toBeGreaterThan(roleRank('Traceur'));
    });

    it('sorts members by importance, keeps name order inside a rank and does not mutate the input', () => {
      const members = [
        { name: 'Bruno', role: ['Resp. calendrier'] },
        { name: 'Christian', role: ['Capitaine de Route', 'Membre du comité', 'Admin'] },
        { name: 'Dany', role: ['Resp. maillots', 'Capitaine de Route'] },
        { name: 'Jérôme', role: ['Traceur', 'Admin', 'Capitaine de Route'] },
        { name: 'Zoé', role: ['Président'] },
        { name: 'Yann', role: ['Vice-Président'] },
        { name: 'Xavier', role: ['Trésorier'] },
      ];
      const copy = [...members];
      expect(sortMembersByRole(members).map((m) => m.name)).toEqual([
        'Zoé',
        'Yann',
        'Xavier',
        'Christian',
        'Jérôme',
        'Dany',
        'Bruno',
      ]);
      expect(members).toEqual(copy);
    });
  });
});

describe('primaryRoleLabel (admin topbar badge)', () => {
  it('prints the most important role only, in French', () => {
    expect(primaryRoleLabel(['Admin', 'WebMaster', 'Member'])).toBe('Administrateur');
    expect(primaryRoleLabel(['Member', 'Trésorier'])).toBe('Trésorier');
  });

  it('falls back to Membre when no role is stored', () => {
    expect(primaryRoleLabel(undefined)).toBe('Membre');
    expect(primaryRoleLabel([])).toBe('Membre');
  });
});
