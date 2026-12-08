/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import LeaderboardView from '@/app/leaderboard/LeaderboardView';
import { HallOfFameMember } from '@/app/lib/carreVert';

vi.mock('next/link', () => ({
  default: ({ children, href, _prefetch, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

describe('LeaderboardView Component (app/leaderboard/LeaderboardView.tsx)', () => {
  const mockAvailableYears = [2024, 2025, 2026, 2027];

  const mockSeasonalEntries = [
    { id: 'm1', name: 'Luciano Szustak', group: 'A-', rides: 24, dates: ['2026-04-04', '2026-04-11'] },
    { id: 'm2', name: 'Michaël Moreaux', group: 'A', rides: 22, dates: ['2026-04-04'] },
    { id: 'm3', name: 'Ludovic Gustin', group: 'A', rides: 19, dates: ['2026-04-11'] },
    { id: 'm4', name: 'Alain D', group: 'B', rides: 15, dates: ['2026-04-04'] },
    { id: 'm5', name: 'Bernard C', group: 'C', rides: 10, dates: ['2026-04-11'] },
  ];

  const mockEvents = [
    { id: 'ev-1', isoDate: '2026-04-04', location: 'Blanmont - Place', distances: '85' } as any,
    { id: 'ev-2', isoDate: '2026-04-11', location: 'Villers-la-Ville', distances: '92' } as any,
  ];

  const mockHallOfFame: HallOfFameMember[] = [
    {
      id: 'm1',
      name: 'Luciano Szustak',
      group: 'A-',
      totalCarres: 78,
      totalPhysicalRides: 85,
      activeSeasons: [2024, 2025, 2026],
      seasonBreakdown: {
        2024: { year: 2024, carres: 28, physicalRides: 30, dates: ['2024-04-06'], isChampion: true },
        2025: { year: 2025, carres: 26, physicalRides: 28, dates: ['2025-05-03'], isPodium: true },
        2026: { year: 2026, carres: 24, physicalRides: 27, dates: ['2026-04-04'], isChampion: true },
        2027: { year: 2027, carres: 0, physicalRides: 0, dates: [] },
      },
      allDates: ['2024-04-06', '2025-05-03', '2026-04-04'],
      honors: ['Champion 2024', 'Champion 2026'],
      fidelityGrade: 'legend',
      fidelityGradeLabel: 'Légende du club',
    },
    {
      id: 'm2',
      name: 'Michaël Moreaux',
      group: 'A',
      totalCarres: 72,
      totalPhysicalRides: 79,
      activeSeasons: [2024, 2025, 2026],
      seasonBreakdown: {
        2024: { year: 2024, carres: 25, physicalRides: 27, dates: ['2024-04-06'], isPodium: true },
        2025: { year: 2025, carres: 25, physicalRides: 27, dates: ['2025-05-03'], isChampion: true },
        2026: { year: 2026, carres: 22, physicalRides: 25, dates: ['2026-04-04'], isPodium: true },
        2027: { year: 2027, carres: 0, physicalRides: 0, dates: [] },
      },
      allDates: ['2024-04-06', '2025-05-03', '2026-04-04'],
      honors: ['Champion 2025'],
      fidelityGrade: 'legend',
      fidelityGradeLabel: 'Légende du club',
    },
    {
      id: 'm3',
      name: 'Ludovic Gustin',
      group: 'A',
      totalCarres: 48,
      totalPhysicalRides: 52,
      activeSeasons: [2025, 2026],
      seasonBreakdown: {
        2024: { year: 2024, carres: 0, physicalRides: 0, dates: [] },
        2025: { year: 2025, carres: 29, physicalRides: 31, dates: ['2025-05-03'], isPodium: true },
        2026: { year: 2026, carres: 19, physicalRides: 21, dates: ['2026-04-11'] },
        2027: { year: 2027, carres: 0, physicalRides: 0, dates: [] },
      },
      allDates: ['2025-05-03', '2026-04-11'],
      honors: ['Podium 2025'],
      fidelityGrade: 'pillar',
      fidelityGradeLabel: 'Pilier du peloton',
    },
    {
      id: 'm4',
      name: 'Alain D',
      group: 'B',
      totalCarres: 22,
      totalPhysicalRides: 24,
      activeSeasons: [2025, 2026],
      seasonBreakdown: {
        2024: { year: 2024, carres: 0, physicalRides: 0, dates: [] },
        2025: { year: 2025, carres: 7, physicalRides: 8, dates: [] },
        2026: { year: 2026, carres: 15, physicalRides: 16, dates: ['2026-04-04'] },
        2027: { year: 2027, carres: 0, physicalRides: 0, dates: [] },
      },
      allDates: ['2026-04-04'],
      honors: [],
      fidelityGrade: 'veteran',
      fidelityGradeLabel: 'Sociétaire émérite',
    },
  ];

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('Member Privacy & Access Protection', () => {
    it('displays lock cartouche and restricts member attendance when not authenticated', () => {
      render(
        <LeaderboardView
          entries={mockSeasonalEntries}
          events={mockEvents}
          totalPossibleRides={30}
          selectedYear={2026}
          availableYears={mockAvailableYears}
          isHallOfFame={false}
          hallOfFame={mockHallOfFame}
          isAuthenticated={false}
        />
      );

      // Lock message should be displayed
      expect(screen.getByText(/Espace membres : données d'assiduité réservées/i)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /se connecter avec mon compte membre/i })).toHaveAttribute(
        'href',
        '/login?redirect=/leaderboard?year=2026'
      );

      // Member names and individual attendance should NOT be rendered
      expect(screen.queryByText('Luciano Szustak')).not.toBeInTheDocument();
      expect(screen.queryByText('Michaël Moreaux')).not.toBeInTheDocument();
    });

    it('displays lock cartouche on Panthéon when not authenticated', () => {
      render(
        <LeaderboardView
          entries={mockSeasonalEntries}
          events={mockEvents}
          totalPossibleRides={30}
          selectedYear={2026}
          availableYears={mockAvailableYears}
          isHallOfFame={true}
          hallOfFame={mockHallOfFame}
          isAuthenticated={false}
        />
      );

      expect(screen.getByText(/Espace membres : données d'assiduité réservées/i)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /se connecter avec mon compte membre/i })).toHaveAttribute(
        'href',
        '/login?redirect=/leaderboard?year=hall-of-fame'
      );
      expect(screen.queryByText('Grand pilier (78 carrés)')).not.toBeInTheDocument();
    });
  });

  describe('Multi-Season Navigation', () => {
    it('renders navigation links for all available seasons (2024, 2025, 2026, 2027) and Panthéon', () => {
      render(
        <LeaderboardView
          entries={mockSeasonalEntries}
          events={mockEvents}
          totalPossibleRides={30}
          selectedYear={2026}
          availableYears={mockAvailableYears}
          isHallOfFame={false}
          hallOfFame={mockHallOfFame}
          isAuthenticated={true}
        />
      );

      // Verify each season link exists
      mockAvailableYears.forEach((year) => {
        const link = screen.getByRole('link', { name: String(year) });
        expect(link).toBeInTheDocument();
        expect(link).toHaveAttribute('href', `/leaderboard?year=${year}`);
      });

      // Verify Panthéon link exists
      const hofLink = screen.getByRole('link', { name: /panthéon/i });
      expect(hofLink).toBeInTheDocument();
      expect(hofLink).toHaveAttribute('href', '/leaderboard?year=all');

      // Selected year 2026 should have aria-current="page"
      const selectedYearLink = screen.getByRole('link', { name: '2026' });
      expect(selectedYearLink).toHaveAttribute('aria-current', 'page');
    });
  });

  describe('Seasonal Leaderboard View', () => {
    it('displays the title and stat strip for season 2026', () => {
      render(
        <LeaderboardView
          entries={mockSeasonalEntries}
          events={mockEvents}
          totalPossibleRides={30}
          selectedYear={2026}
          availableYears={mockAvailableYears}
          isHallOfFame={false}
          hallOfFame={mockHallOfFame}
          isAuthenticated={true}
        />
      );

      // Headline
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Le Carré Vert 2026/);

      // Top leader in stat strip
      expect(screen.getByText(/Leader \(24 sorties\)/i)).toBeInTheDocument();

      // Number of ranked members
      expect(screen.getByText('Membres classés').closest('div')).toHaveTextContent('5');

      // Total possible rides
      expect(screen.getByText('30')).toBeInTheDocument();
      expect(screen.getByText('Sorties éligibles')).toBeInTheDocument();
    });

    it('renders the top 3 podium plates and every ranked rider in the matrix', () => {
      render(
        <LeaderboardView
          entries={mockSeasonalEntries}
          events={mockEvents}
          totalPossibleRides={30}
          selectedYear={2026}
          availableYears={mockAvailableYears}
          isHallOfFame={false}
          hallOfFame={mockHallOfFame}
          isAuthenticated={true}
        />
      );

      // 1st place (French ordinals, #305)
      expect(screen.getByText('1er')).toBeInTheDocument();
      // Legend, podium plate and matrix row
      expect(screen.getAllByText('Luciano Szustak').length).toBe(3);
      expect(within(screen.getByRole('button', { name: /Luciano Szustak, 1er$/ })).getByText('24')).toBeInTheDocument();

      // 2nd place
      expect(screen.getByText('2e')).toBeInTheDocument();
      expect(screen.getAllByText('Michaël Moreaux')).toHaveLength(2); // podium plate and matrix row
      expect(within(screen.getByRole('button', { name: /Michaël Moreaux, 2e$/ })).getByText('22')).toBeInTheDocument();

      // 3rd place
      expect(screen.getByText('3e')).toBeInTheDocument();
      expect(screen.getAllByText('Ludovic Gustin')).toHaveLength(2); // podium plate and matrix row
      expect(within(screen.getByRole('button', { name: /Ludovic Gustin, 3e$/ })).getByText('19')).toBeInTheDocument();

      // Matrix rows (#4 and #5; the podium riders are ranked there too)
      expect(screen.getByText('#1')).toBeInTheDocument();
      expect(screen.getByText('#4')).toBeInTheDocument();
      expect(screen.getByText('Alain D')).toBeInTheDocument();
      expect(screen.getByText('#5')).toBeInTheDocument();
      expect(screen.getByText('Bernard C')).toBeInTheDocument();
    });

    it('ranks the podium and the table inside the chosen group, the header keeping the club leader', () => {
      render(
        <LeaderboardView
          entries={mockSeasonalEntries}
          events={mockEvents}
          totalPossibleRides={30}
          selectedYear={2026}
          availableYears={mockAvailableYears}
          isHallOfFame={false}
          hallOfFame={mockHallOfFame}
          isAuthenticated={true}
        />
      );

      const filter = screen.getByRole('group', { name: 'Filtrer le classement par groupe' });
      expect(within(filter).getByRole('button', { name: /Tous/ })).toHaveAttribute('aria-pressed', 'true');
      // Default settings: A and A- are separate groups, each listed with its riders.
      expect(within(filter).getAllByRole('button').map((b) => b.textContent)).toEqual(['Tous 5', 'A 2', 'A- 1', 'B 1', 'C 1']);

      fireEvent.click(within(filter).getByRole('button', { name: /^A 2$/ }));
      expect(within(filter).getByRole('button', { name: /^A 2$/ })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('heading', { name: "Tableau d'honneur · A" })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Michaël Moreaux, 1er$/ })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Ludovic Gustin, 2e$/ })).toBeInTheDocument();
      expect(screen.queryByText('Alain D')).not.toBeInTheDocument();
      // The sheet header still names the club leader.
      expect(screen.getAllByText('Luciano Szustak')).toHaveLength(1);
      expect(window.location.search).toContain('group=A');

      fireEvent.click(within(filter).getByRole('button', { name: /Tous/ }));
      expect(screen.getByRole('heading', { name: "Tableau d'honneur" })).toBeInTheDocument();
      expect(window.location.search).not.toContain('group=');
    });

    it('opens on the group named in the URL and falls back to every rider for an unknown one', () => {
      const { unmount } = render(
        <LeaderboardView
          entries={mockSeasonalEntries}
          events={mockEvents}
          totalPossibleRides={30}
          selectedYear={2026}
          availableYears={mockAvailableYears}
          initialGroup="b"
          isAuthenticated={true}
        />
      );
      expect(screen.getByRole('button', { name: /Alain D, 1er$/ })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: '2025' })).toHaveAttribute('href', '/leaderboard?year=2025&group=B');
      unmount();

      render(
        <LeaderboardView
          entries={mockSeasonalEntries}
          events={mockEvents}
          totalPossibleRides={30}
          selectedYear={2026}
          availableYears={mockAvailableYears}
          initialGroup="Z"
          isAuthenticated={true}
        />
      );
      expect(screen.getByRole('heading', { name: "Tableau d'honneur" })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Luciano Szustak, 1er$/ })).toBeInTheDocument();
    });

    it('names every rider tied for first place and says ex æquo (#305)', () => {
      const tied = [
        { id: 'e1', name: 'Éric Bastin', group: 'A', rides: 39, dates: [] },
        { id: 'e2', name: 'David Wauters', group: 'A', rides: 39, dates: [] },
        { id: 'e3', name: 'Julie Renard', group: 'B', rides: 30, dates: [] },
      ];
      render(
        <LeaderboardView
          entries={tied}
          events={mockEvents}
          totalPossibleRides={40}
          selectedYear={2026}
          availableYears={mockAvailableYears}
          isHallOfFame={false}
          hallOfFame={[]}
          isAuthenticated={true}
        />
      );

      // Legend: both names, one ex æquo hint
      expect(screen.getByText('Éric Bastin, David Wauters')).toBeInTheDocument();
      expect(screen.getByText(/Ex æquo \(39 sorties\)/)).toBeInTheDocument();
      // Podium labels: both cards say 1er ex æquo, the third rider is 3e
      expect(screen.getAllByText('1er ex æquo')).toHaveLength(2);
      expect(screen.getByText('3e')).toBeInTheDocument();
      // One reading order on every width: the podium wrapper of the first card is first on phones and on desktop
      const first = screen.getByRole('button', { name: /Éric Bastin, 1er ex æquo/ }).parentElement as HTMLElement;
      const second = screen.getByRole('button', { name: /David Wauters, 1er ex æquo/ }).parentElement as HTMLElement;
      expect(first.className).toContain('order-1');
      expect(first.className).toContain('lg:order-1');
      expect(second.className).toContain('order-2');
      expect(second.className).toContain('lg:order-2');
    });

    it('keeps the winner in the middle on wide screens when first place is not shared (#305)', () => {
      render(
        <LeaderboardView
          entries={mockSeasonalEntries}
          events={mockEvents}
          totalPossibleRides={30}
          selectedYear={2026}
          availableYears={mockAvailableYears}
          isHallOfFame={false}
          hallOfFame={mockHallOfFame}
          isAuthenticated={true}
        />
      );

      const winner = screen.getByRole('button', { name: /Luciano Szustak, 1er$/ }).parentElement as HTMLElement;
      expect(winner.className).toContain('order-1');
      expect(winner.className).toContain('lg:order-2');
    });

    it('prints the unit next to the count so phone rows need no column labels (#306)', () => {
      render(
        <LeaderboardView
          entries={mockSeasonalEntries}
          events={mockEvents}
          totalPossibleRides={30}
          selectedYear={2026}
          availableYears={mockAvailableYears}
          isHallOfFame={false}
          hallOfFame={mockHallOfFame}
          isAuthenticated={true}
        />
      );

      const row = screen.getByRole('button', { name: /Alain D, rang 4/ }).closest('tr') as HTMLElement;
      expect(row).toHaveTextContent(/15\s*sorties/);
      // The generic labelled-card layout (repeated labels) is not used for this table.
      expect(row.closest('.table-stack')).toBeNull();
    });

    it('does not bold names or counts of the table without explaining it (#344)', () => {
      render(
        <LeaderboardView
          entries={mockSeasonalEntries}
          events={mockEvents}
          totalPossibleRides={30}
          selectedYear={2026}
          availableYears={mockAvailableYears}
          isHallOfFame={false}
          hallOfFame={mockHallOfFame}
          isAuthenticated={true}
        />
      );

      const names = ['Alain D', 'Bernard C'].map((n) => screen.getByText(n).className);
      expect(names[0]).toBe(names[1]);
    });

    it('renders empty state when season has no recorded rides', () => {
      render(
        <LeaderboardView
          entries={[]}
          events={[]}
          totalPossibleRides={0}
          selectedYear={2027}
          availableYears={mockAvailableYears}
          isHallOfFame={false}
          hallOfFame={mockHallOfFame}
          isAuthenticated={true}
        />
      );

      expect(screen.getByText(/Aucun classement pour la saison 2027/i)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /voir le calendrier/i })).toHaveAttribute('href', '/calendrier');
      expect(screen.getByRole('link', { name: /consulter le panthéon/i })).toHaveAttribute('href', '/leaderboard?year=all');
    });
  });

  describe('Panthéon View', () => {
    it('displays the Panthéon title, career stat strip, and fidelity badges', () => {
      render(
        <LeaderboardView
          entries={mockSeasonalEntries}
          events={mockEvents}
          totalPossibleRides={30}
          selectedYear={2026}
          availableYears={mockAvailableYears}
          isHallOfFame={true}
          hallOfFame={mockHallOfFame}
          isAuthenticated={true}
        />
      );

      // Headline
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Panthéon/);

      // Hero Stat Strip
      expect(screen.getByText(/Grand pilier \(78 carrés\)/i)).toBeInTheDocument();
      expect(screen.getByText('Membres au palmarès')).toBeInTheDocument();
      expect(screen.getByText(/Saisons \(2024 – 2027\)/i)).toBeInTheDocument();

      // Podium Top 3 historique
      expect(screen.getByText('Grand pilier')).toBeInTheDocument();
      expect(screen.getByText('2e légende')).toBeInTheDocument();
      expect(screen.getByText('3e légende')).toBeInTheDocument();

      // Cumulative stats & Fidelity badges
      expect(screen.getAllByText('Légende du club').length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText('Pilier du peloton')).toBeInTheDocument();

      // Honors badges
      expect(screen.getByText('Champion 2024')).toBeInTheDocument();
      expect(screen.getByText('Champion 2025')).toBeInTheDocument();
    });
  });

  describe('Rank movement at the latest ride', () => {
    // Rides on 4, 11 and 18 April 2026; the 18th is the latest.
    const moving = [
      { id: 'a', name: 'Anne', group: 'A', rides: 5, dates: ['2026-04-18'] },
      { id: 'b', name: 'Bruno', group: 'A', rides: 4, dates: ['2026-04-04'] },
      { id: 'c', name: 'Cécile', group: 'B', rides: 4, dates: ['2026-04-11'] },
      { id: 'd', name: 'David', group: 'B', rides: 3, dates: ['2026-04-18'] },
      { id: 'e', name: 'Emma', group: 'C', rides: 3, dates: ['2026-04-04'] },
    ];

    it('shows places gained and lost in the table, on the podium and in the drawer', () => {
      render(
        <LeaderboardView
          entries={moving}
          events={mockEvents}
          totalPossibleRides={3}
          selectedYear={2026}
          availableYears={mockAvailableYears}
          isHallOfFame={false}
          hallOfFame={[]}
          isAuthenticated={true}
        />
      );

      // David climbs from 5th to 4th (shared): ▲1 in his table row, named for screen readers.
      const row = screen.getByRole('button', {
        name: 'Voir les présences de David, rang 4, gagne 1 place à la sortie du 18 avr. 2026',
      });
      expect(within(row.closest('tr') as HTMLElement).getByText('▲1')).toBeInTheDocument();
      // Bruno drops from a shared 1st to a shared 2nd on the podium; Anne and Emma keep their rank.
      expect(within(screen.getAllByRole('button', { name: /présences de Bruno/ })[0]).getByText('▼1')).toBeInTheDocument();
      expect(within(screen.getAllByRole('button', { name: /présences de Anne/ })[0]).queryByText(/[▲▼]/)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Voir les présences de Emma, rang 4' })).toBeInTheDocument();

      fireEvent.click(row);
      const dialog = screen.getByRole('dialog');
      expect(within(dialog).getByText('Gagne 1 place à la sortie du 18 avr. 2026')).toBeInTheDocument();
      expect(within(dialog).getByRole('img', { name: 'Présent à 1 sortie sur 3' })).toBeInTheDocument();
    });
  });

  describe('Slide-Over Member Drawer', () => {
    it('opens drawer on podium card click, displays attendances and closes on close button', () => {
      render(
        <LeaderboardView
          entries={mockSeasonalEntries}
          events={mockEvents}
          totalPossibleRides={30}
          selectedYear={2026}
          availableYears={mockAvailableYears}
          isHallOfFame={false}
          hallOfFame={mockHallOfFame}
          isAuthenticated={true}
        />
      );

      // Find Luciano card
      const championCard = screen.getByRole('button', { name: /voir les présences de luciano szustak, 1er/i });
      fireEvent.click(championCard);

      // Drawer dialog should appear
      const dialog = screen.getByRole('dialog');
      expect(dialog).toBeInTheDocument();
      expect(screen.getByText(/Saison 2026/)).toBeInTheDocument();

      // The season strip replaces the date list: one tick per club ride, filled when present
      expect(within(dialog).getByText('2 / 2 sorties')).toBeInTheDocument();
      expect(within(dialog).getByRole('img', { name: 'Présent à 2 sorties sur 2' })).toBeInTheDocument();
      expect(within(dialog).queryByRole('link', { name: /^Sortie du/ })).not.toBeInTheDocument();
      // The latest ride still opens the calendar
      expect(within(dialog).getByRole('link', { name: /11 avr\. 2026/ })).toHaveAttribute(
        'href',
        '/calendrier?date=2026-04-11&event=ev-2'
      );

      // Close button
      const closeBtn = screen.getByRole('button', { name: /fermer le panneau de détails/i });
      fireEvent.click(closeBtn);

      // Drawer should disappear
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('opens drawer for Panthéon member showing multi-season breakdown', () => {
      render(
        <LeaderboardView
          entries={mockSeasonalEntries}
          events={mockEvents}
          totalPossibleRides={30}
          selectedYear={2026}
          availableYears={mockAvailableYears}
          isHallOfFame={true}
          hallOfFame={mockHallOfFame}
          isAuthenticated={true}
        />
      );

      // Click Luciano in Panthéon
      const hofCard = screen.getByRole('button', { name: /voir le palmarès de luciano szustak/i });
      fireEvent.click(hofCard);

      const dialog = screen.getByRole('dialog');
      expect(dialog).toBeInTheDocument();
      expect(screen.getByText('Dossier palmarès')).toBeInTheDocument();
      expect(screen.getByText('Ventilation par saison')).toBeInTheDocument();
      expect(screen.getByText('Saison 2024')).toBeInTheDocument();
      expect(screen.getByText('28 Carrés Verts')).toBeInTheDocument();
      expect(screen.getByText('Saison 2025')).toBeInTheDocument();
      expect(screen.getByText('26 Carrés Verts')).toBeInTheDocument();
    });

    // Regression #270: `w-screen` (100vw) inside a `pl-10` wrapper made the panel 40px wider
    // than a 390px phone, clipping the close cross, stat tiles and « Fermer ».
    it('keeps the drawer panel within the viewport on phones and capped at 448px on desktop', () => {
      render(
        <LeaderboardView
          entries={mockSeasonalEntries}
          events={mockEvents}
          totalPossibleRides={30}
          selectedYear={2026}
          availableYears={mockAvailableYears}
          isHallOfFame={false}
          hallOfFame={mockHallOfFame}
          initialMemberId="m1"
          isAuthenticated={true}
        />
      );

      // The panel is the flex column that contains the drawer title.
      const panel = within(screen.getByRole('dialog')).getByRole('heading', { level: 2 }).closest('.flex-col') as HTMLElement;
      const wrapper = panel.parentElement as HTMLElement;
      const panelClasses = panel.className.split(/\s+/);
      const wrapperClasses = wrapper.className.split(/\s+/);

      // The viewport-width unit must not be used on the panel nor on its padded wrapper.
      expect(panelClasses).not.toContain('w-screen');
      expect(wrapperClasses).not.toContain('w-screen');

      // Wrapper: 40px backdrop strip + panel, shrinks to the viewport (width: 100%).
      expect(wrapperClasses).toContain('pl-10');
      expect(wrapperClasses).toContain('w-full');
      // 28rem panel (max-w-md = 448px) + 2.5rem strip (pl-10).
      expect(wrapperClasses).toContain('max-w-[30.5rem]');

      // Panel: fills the wrapper's content box, may shrink below its content, never above 448px.
      expect(panelClasses).toContain('w-full');
      expect(panelClasses).toContain('min-w-0');
      expect(panelClasses).toContain('max-w-md');
    });

    it('closes drawer on Escape key', () => {
      render(
        <LeaderboardView
          entries={mockSeasonalEntries}
          events={mockEvents}
          totalPossibleRides={30}
          selectedYear={2026}
          availableYears={mockAvailableYears}
          isHallOfFame={false}
          hallOfFame={mockHallOfFame}
          initialMemberId="m1"
          isAuthenticated={true}
        />
      );

      expect(screen.getByRole('dialog')).toBeInTheDocument();

      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});
