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

  it('gives the catalogue its own group and puts audit + settings under Configuration (#447)', () => {
    const group = (title: string): string[] =>
      navigationGroups.find((g) => g.title === title)?.items.map((i) => i.href) ?? [];
    expect(group('Catalogue & Boutique')).toEqual([
      '/admin/equipements',
      '/admin/equipements/previsions',
      '/admin/commandes',
    ]);
    expect(group('Configuration')).toEqual(['/admin/logs', '/admin/settings', '/admin/acces']);
    expect(group('Gestion du Club')).not.toContain('/admin/equipements');
    expect(group('Gestion du Club')).not.toContain('/admin/logs');
    // The delegated dashboard groups sections like the sidebar does.
    const items = navigationGroups.flatMap((g) => g.items.map((i) => ({ href: i.href, group: g.title })));
    for (const section of ADMIN_SECTIONS) {
      expect(section.group, section.id).toBe(items.find((i) => i.href === section.pages[0])?.group);
    }
  });

  it('keeps Portraits & Cadrage out of the Membres entry', () => {
    expect(navItemForPath('/admin/members/photos')?.name).toBe('Portraits & Cadrage');
    expect(navItemForPath('/admin/members/m-julie/edit')?.name).toBe('Membres du Club');
    const members = navigationGroups.flatMap((g) => g.items).find((i) => i.href === '/admin/members')!;
    expect(isNavItemActive(members, '/admin/members/photos')).toBe(false);
  });

  it('keeps Prévisions de stock out of the Équipements entry', () => {
    expect(navItemForPath('/admin/equipements/previsions')?.name).toBe('Prévisions de stock');
    expect(navItemForPath('/admin/equipements/MaiCXPRO/edit')?.name).toBe('Équipements Club');
    expect(getAdminBreadcrumbs('/admin/equipements/previsions').map((c) => c.label)).toEqual(['Admin', 'Prévisions de stock']);
    expect(getAdminBreadcrumbs('/admin/equipements/inventaire').map((c) => c.label)).toEqual(['Admin', 'Équipements Club', 'Compter le stock']);
  });

  it('marks add-trace and the events sub-pages on their section', () => {
    expect(navItemForPath('/admin/add-trace')?.name).toBe('Traces & Parcours GPS');
    expect(navItemForPath('/admin/events/import')?.name).toBe('Événements & Sorties');
    expect(navItemForPath('/admin/events/prefill')?.name).toBe('Événements & Sorties');
    expect(navItemForPath('/admin/events/planning')?.name).toBe('Événements & Sorties');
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

  it('names the season import', () => {
    expect(labels('/admin/carre-vert/import').at(-1)).toBe('Import de la saison');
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
    expect(labels('/admin/add-trace')).toEqual(['Admin', 'Traces & Parcours GPS', 'Ajouter une trace']);
    expect(labels('/admin/members/m-julie/reset-password')).toEqual(['Admin', 'Membres du Club', 'Mot de passe']);
    expect(labels('/admin/events/new')).toEqual(['Admin', 'Événements & Sorties', 'Nouvelle sortie']);
    expect(labels('/admin/events/import')).toEqual(['Admin', 'Événements & Sorties', 'Import du calendrier']);
    expect(labels('/admin/events/prefill')).toEqual(['Admin', 'Événements & Sorties', 'Préremplir le calendrier']);
    expect(labels('/admin/events/planning')).toEqual(['Admin', 'Événements & Sorties', 'Planning annuel']);
    expect(labels('/admin/add-trace')).toEqual(['Admin', 'Traces & Parcours GPS', 'Ajouter une trace']);
    expect(labels('/admin/sondages/poll_1')).toEqual(['Admin', 'Sondages week-end', 'Détail']);
  });

  it('never links the current page', () => {
    const trail = getAdminBreadcrumbs('/admin/blog/post_1/edit');
    expect(trail[trail.length - 1].href).toBeUndefined();
    expect(trail[1].href).toBe('/admin/blog');
  });
});