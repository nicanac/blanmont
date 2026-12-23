/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import React from 'react';
import { parseChangelog, SECURITY_TEXT } from '@/app/lib/changelog';
import { ReleaseTimeline, MonthArchive } from '@/app/features/nouveautes/components/ReleaseTimeline';
import { getReleases } from '@/app/lib/changelog-source';

vi.mock('@/app/components/carte/TerritoryMap', () => ({ default: () => null }));

const many = Array.from({ length: 9 }, (_, i) => `- feat(sondage): feature ${i + 1}`).join('\n');
const releases = parseChangelog(`
## [0.3.0] - 2026-11-28
### Added
${many}
### Fixed
- fix(auth): close account-takeover paths found in review (\`0b63b85\`)
### Chores
- chore(manuel): refresh the manual (#12) (\`abcdef1\`)
## [0.2.1] - 2026-10-02
### Fixed
- fix(calendrier): show the trace at once (#245) (\`eb36ead\`)
## [0.2.0] - 2026-10-01
## [0.1.0] - 2026-09-15
### Added
- Initial commit (\`67b0ff6\`)
`);

describe('ReleaseTimeline (app/features/nouveautes/components/ReleaseTimeline.tsx)', () => {
  it('prints each release with its anchor, date and changes by kind', () => {
    render(<ReleaseTimeline releases={releases} currentVersion="0.3.0" />);

    const items = screen.getAllByRole('listitem').filter((li) => li.id);
    expect(items.map((li) => li.id)).toEqual(['v0-3-0', 'v0-2-1', 'v0-2-0', 'v0-1-0']);

    const latest = items[0];
    expect(within(latest).getByRole('heading', { level: 3, name: 'v0.3.0' })).toBeInTheDocument();
    expect(within(latest).getByText('28 nov. 2026').closest('time')).toHaveAttribute(
      'dateTime',
      '2026-11-28'
    );
    expect(
      within(latest).getAllByRole('heading', { level: 4 }).map((h) => h.textContent)
    ).toEqual(['Nouveautés', 'Corrections', 'Maintenance']);
    expect(within(latest).getByText('Refresh the manual')).toBeInTheDocument();
    // The area and the line read as two words, not "SondageFeature 1".
    expect(within(latest).getAllByRole('listitem')[0]).toHaveTextContent(/^Sondage Feature 1$/);
  });

  it('marks only the deployed release as live', () => {
    render(<ReleaseTimeline releases={releases} currentVersion="0.3.0" />);
    expect(screen.getAllByText('En ligne')).toHaveLength(1);
    expect(within(document.getElementById('v0-3-0')!).getByText('En ligne')).toBeInTheDocument();
  });

  it('folds the lines beyond six into a disclosure', () => {
    render(<ReleaseTimeline releases={releases} currentVersion={null} />);
    const latest = document.getElementById('v0-3-0')!;
    const more = within(latest).getByText('Voir les 3 autres');
    const details = more.closest('details')!;
    expect(details).not.toHaveAttribute('open');
    expect(within(details).getByText('Feature 9')).toBeInTheDocument();
    expect(within(latest).getByText('Feature 6').closest('details')).toBeNull();
  });

  it('prints security fixes without their details', () => {
    render(<ReleaseTimeline releases={releases} currentVersion={null} />);
    expect(screen.getByText(SECURITY_TEXT)).toBeInTheDocument();
    expect(screen.queryByText(/takeover/i)).toBeNull();
  });

  it('says so when a release has no line', () => {
    render(<ReleaseTimeline releases={releases} currentVersion={null} />);
    expect(
      within(document.getElementById('v0-2-0')!).getByText('Réglages techniques, sans changement visible sur le site.')
    ).toBeInTheDocument();
  });
});

describe('MonthArchive', () => {
  it('folds older releases into one closed disclosure per month', () => {
    render(
      <MonthArchive
        months={[
          { key: '2026-10', label: 'Octobre 2026', releases: releases.slice(1, 3) },
          { key: '2026-09', label: 'Septembre 2026', releases: releases.slice(3) },
        ]}
        currentVersion="0.3.0"
      />
    );
    const summaries = Array.from(document.querySelectorAll('summary'));
    expect(summaries).toHaveLength(2);
    expect(summaries[0]).toHaveTextContent('Octobre 2026, 2 versions · v0.2.0 → v0.2.1');
    expect(summaries[1]).toHaveTextContent(/^Septembre 2026, 1 version$/);
    for (const s of summaries) expect(s.closest('details')).not.toHaveAttribute('open');
  });
});

describe('/nouveautes page (app/nouveautes/page.tsx)', () => {
  it('opens on the sheet header with the live edition and lists the latest releases', async () => {
    const { default: NouveautesPage } = await import('@/app/nouveautes/page');
    const all = getReleases();
    render(<NouveautesPage />);

    expect(screen.getByRole('heading', { level: 1, name: 'Nouveautés du site' })).toBeInTheDocument();
    expect(screen.getByText(`Feuille · Nouveautés · Édition ${all[0].version}`)).toBeInTheDocument();
    expect(screen.getByText('Édition en ligne').nextElementSibling).toHaveTextContent(
      `v${all[0].version}`
    );
    expect(screen.getByText('Depuis le lancement').nextElementSibling).toHaveTextContent(
      `${all.length} versions` // toHaveTextContent folds the no-break space
    );

    // Twelve releases in full, the rest folded by month.
    const recent = screen.getByRole('region', { name: 'Dernières versions' });
    expect(within(recent).getAllByRole('heading', { level: 3 }).length).toBeGreaterThanOrEqual(12);
    expect(screen.getByRole('heading', { level: 2, name: 'Versions précédentes' })).toBeInTheDocument();
    expect(document.getElementById(`v${all[0].version.replace(/\./g, '-')}`)).not.toBeNull();

    // Latest features link to their release on the same page.
    const features = screen.getByRole('region', { name: 'Dernières nouveautés' });
    for (const link of within(features).getAllByRole('link')) {
      expect(link.getAttribute('href')).toMatch(/^#v\d+-\d+-\d+/);
    }
  });
});
