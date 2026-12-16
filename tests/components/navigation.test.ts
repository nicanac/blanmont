import { describe, it, expect } from 'vitest';
import {
  CLUB_PATHS,
  buildOutingsNavigation,
  buildClubDiscover,
  buildClubMenu,
  clubLife,
  communityNavigation,
  footerNavigation,
  userNavigation,
} from '@/app/components/layout/navigation';

const GROUPS = 'GR1, GR2, GR3, GR4 & VTT';

describe('navbar menus (app/components/layout/navigation.ts)', () => {
  it('lists Parcours GPS under "Vie du club & activités", not in the top bar (#234)', () => {
    const topBar = [...buildOutingsNavigation(GROUPS), ...communityNavigation];
    expect(topBar.map((item) => item.href)).not.toContain('/traces');

    const parcours = clubLife.find((item) => item.href === '/traces');
    expect(parcours?.name).toBe('Parcours GPS');
  });

  it('keeps the top bar to four links so the labels stay on one line', () => {
    const topBar = [...buildOutingsNavigation(GROUPS), ...communityNavigation];
    expect(topBar.map((item) => item.name)).toEqual([
      'Calendrier',
      'Sondage du week-end',
      'Membres',
      'Actualités',
    ]);
  });

  it('highlights "Le Club" on every route of its mega-menu, traces included', () => {
    const clubRoutes = [...buildClubDiscover(GROUPS), ...clubLife]
      .map((item) => item.href)
      .filter((href) => !href.startsWith('/le-club/'));
    for (const href of clubRoutes) {
      expect(CLUB_PATHS).toContain(href);
    }
    expect(CLUB_PATHS).toContain('/traces');
  });

  it('balances the "Le Club" mega-menu into three columns listing every club page once', () => {
    const columns = buildClubMenu(GROUPS);
    expect(columns.map((column) => column.title)).toEqual([
      'Découvrir le club',
      'Sur la route',
      'La saison',
    ]);
    expect(columns.map((column) => column.items.length)).toEqual([2, 3, 2]);

    const menuHrefs = columns.flatMap((column) => column.items.map((item) => item.href));
    const clubHrefs = [...buildClubDiscover(GROUPS), ...clubLife].map((item) => item.href);
    expect([...menuHrefs].sort()).toEqual([...clubHrefs].sort());
  });

  it('puts the configured group names in the descriptions', () => {
    const sondage = buildOutingsNavigation(GROUPS).find((item) => item.href === '/sondage');
    expect(sondage?.description).toContain(GROUPS);
    const presentation = buildClubDiscover(GROUPS).find((item) => item.href === '/le-club');
    expect(presentation?.description).toContain(GROUPS);
  });
});

describe('footer columns (#243)', () => {
  const footerHrefs = footerNavigation.flatMap((column) => column.items.map((item) => item.href));

  it('links every page of the navbar menus', () => {
    const navbar = [
      ...buildOutingsNavigation(GROUPS),
      ...communityNavigation,
      ...buildClubDiscover(GROUPS),
      ...clubLife,
      ...userNavigation,
    ];
    for (const item of navbar) expect(footerHrefs).toContain(item.href);
  });

  it('lists no role-gated page, since every visitor sees the same footer', () => {
    expect(footerHrefs).not.toContain('/admin');
    expect(footerHrefs).not.toContain('/retours');
  });
});
