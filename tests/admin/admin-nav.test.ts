import { describe, it, expect } from 'vitest';
import { ADMIN_SECTIONS } from '@/app/constants/admin-sections';
import {
  getAdminBreadcrumbs,
  isNavItemActive,
  navItemForPath,
  navigationGroups,
} from '@/app/admin/components/admin-nav';

const labels = (path: string): string[] => getAdminBreadcrumbs(path).map((c) => c.label);

describe('admin navigation config', () => {
  it('uses the RBAC section labels for the sections it lists (one name per section)', () => {
    const items = navigationGroups.flatMap((g) => g.items);
    for (const section of ADMIN_SECTIONS) {
      const item = items.find((i) => i.href === section.pages[0]);
      expect(item, section.id).toBeDefined();
      expect(item?.name, section.id).toBe(section.label);
    }
  });

  it('keeps Portraits & Cadrage out of the Membres entry', () => {
    expect(navItemForPath('/admin/members/photos')?.name).toBe('Portraits & Cadrage');
    expect(navItemForPath('/admin/members/m-julie/edit')?.name).toBe('Membres du Club');
    const members = navigationGroups.flatMap((g) => g.items).find((i) => i.href === '/admin/members')!;
    expect(isNavItemActive(members, '/admin/members/photos')).toBe(false);
  });

  it('marks add-trace and the events sub-pages on their section', () => {
    expect(navItemForPath('/admin/add-trace')?.name).toBe('Traces & Parcours GPS');
    expect(navItemForPath('/admin/events/import')?.name).toBe('Événements & Sorties');
  });

  it('places catalogue & orders in their own section and logs & settings in Configuration (#447)', () => {
    const byTitle = new Map(navigationGroups.map((g) => [g.title, g.items.map((i) => i.href)]));

    expect(byTitle.get('Catalogue & Commandes')).toEqual([
      '/admin/equipements',
      '/admin/commandes',
    ]);
    expect(byTitle.get('Configuration')).toEqual([
      '/admin/acces',
      '/admin/logs',
      '/admin/settings',
    ]);

    const gestion = byTitle.get('Gestion du Club') ?? [];
    for (const moved of ['/admin/equipements', '/admin/commandes', '/admin/logs', '/admin/settings']) {
      expect(gestion).not.toContain(moved);
    }

    for (const section of ADMIN_SECTIONS) {
      const group = navigationGroups.find((g) =>
        g.items.some((i) => i.href === section.pages[0])
      );
      expect(group?.title, section.id).toBe(section.group);
    }
  });
});

describe('admin breadcrumbs', () => {
  it('never falls back to a generic « Navigation » crumb', () => {
    for (const path of [
      '/admin/acces',
      '/admin/commandes',
      '/admin/commandes/banque',
      '/admin/commandes/campagnes',
      '/admin/commandes/campagnes/campaign_2026_maillots',
      '/admin/commandes/paiements',
      '/admin/logs',
      '/admin/retours',
      '/admin/inconnu',
    ]) {
      expect(labels(path), path).not.toContain('Navigation');
    }
  });

  it('uses the sidebar label for the section', () => {
    expect(labels('/admin')).toEqual(['Admin', 'Tableau de bord']);
    expect(labels('/admin/blog')).toEqual(['Admin', 'Articles & Blog']);
    expect(labels('/admin/members')).toEqual(['Admin', 'Membres du Club']);
    expect(labels('/admin/statistics')).toEqual(['Admin', 'Statistiques']);
    expect(labels('/admin/logs')).toEqual(['Admin', "Journal d'Activité"]);
    expect(labels('/admin/retours')).toEqual(['Admin', 'Retours visuels']);
    expect(labels('/admin/acces')).toEqual(['Admin', 'Accès & Rôles']);
  });

  it('covers the orders sub-pages', () => {
    expect(labels('/admin/commandes')).toEqual(['Admin', 'Commandes Équipement']);
    expect(labels('/admin/commandes/banque')).toEqual(['Admin', 'Commandes Équipement', 'Banque']);
    expect(labels('/admin/commandes/campagnes')).toEqual(['Admin', 'Commandes Équipement', 'Commandes groupées']);
    expect(labels('/admin/commandes/paiements')).toEqual(['Admin', 'Commandes Équipement', 'Paiements']);
    expect(labels('/admin/commandes/campagnes/campaign_1')).toEqual([
      'Admin',
      'Commandes Équipement',
      'Commandes groupées',
      'Détail',
    ]);
    expect(getAdminBreadcrumbs('/admin/commandes/campagnes/campaign_1')[2].href).toBe('/admin/commandes/campagnes');
  });

  it('ends edit, new, detail and reset pages on a leaf crumb', () => {
    expect(labels('/admin/blog/post_1/edit')).toEqual(['Admin', 'Articles & Blog', 'Modifier']);
    expect(labels('/admin/blog/new')).toEqual(['Admin', 'Articles & Blog', 'Nouvel article']);
    expect(labels('/admin/equipements/MaiCXPRO')).toEqual(['Admin', 'Équipements Club', 'Détail']);
    expect(labels('/admin/equipements/MaiCXPRO/edit')).toEqual(['Admin', 'Équipements Club', 'Modifier']);
    expect(labels('/admin/members/m-julie/edit')).toEqual(['Admin', 'Membres du Club', 'Modifier']);
    expect(labels('/admin/traces/trace_01/edit')).toEqual(['Admin', 'Traces & Parcours GPS', 'Modifier']);
    expect(labels('/admin/traces/import')).toEqual(['Admin', 'Traces & Parcours GPS', 'Importer un parcours']);
    expect(labels('/admin/members/m-julie/reset-password')).toEqual(['Admin', 'Membres du Club', 'Mot de passe']);
    expect(labels('/admin/events/new')).toEqual(['Admin', 'Événements & Sorties', 'Nouvelle sortie']);
    expect(labels('/admin/events/import')).toEqual(['Admin', 'Événements & Sorties', 'Import du calendrier']);
    expect(labels('/admin/add-trace')).toEqual(['Admin', 'Traces & Parcours GPS', 'Ajouter une trace']);
    expect(labels('/admin/sondages/poll_1')).toEqual(['Admin', 'Sondages week-end', 'Détail']);
  });

  it('never links the current page', () => {
    const trail = getAdminBreadcrumbs('/admin/blog/post_1/edit');
    expect(trail[trail.length - 1].href).toBeUndefined();
    expect(trail[1].href).toBe('/admin/blog');
  });
});