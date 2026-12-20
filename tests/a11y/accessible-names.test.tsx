/**
 * @vitest-environment jsdom
 *
 * Accessible names (#274): every icon-only control, field, filter and row checkbox of the
 * back-office top bar and of the routes below exposes a name to assistive technology.
 * axe-core runs its name rules on the rendered DOM; Testing Library role queries then pin
 * the exact French names the issue asks for.
 */
import React from 'react';
import axe from 'axe-core';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { ActivityLog } from '@/app/types/logging';
import type { WeekendPoll } from '@/app/types';

// jsdom has no IntersectionObserver: the animated sidebar icon (motion) observes its own visibility.
beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
      takeRecords(): [] {
        return [];
      }
    }
  );
});

const nav = vi.hoisted(() => ({ pathname: '/admin', params: { id: 'eq-1' } as Record<string, string> }));
const auth = vi.hoisted(() => ({
  value: {
    user: { id: 'u1', name: 'Nico', role: ['Admin'] } as null | { id: string; name: string; role?: string[] },
    isAuthenticated: true,
    isAdmin: true,
    isLoading: false,
  },
}));

vi.mock('next/navigation', () => ({
  usePathname: () => nav.pathname,
  useParams: () => nav.params,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/app/context/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light', resolvedTheme: 'light', setTheme: vi.fn(), toggleTheme: vi.fn(), isMounted: true }),
}));
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => auth.value }));
vi.mock('@/app/admin/components/useMyAdminAccess', () => ({ useMyAdminAccess: () => null }));
vi.mock('next/image', () => ({
  default: ({ src, alt, fill: _f, unoptimized: _u, priority: _p, ...props }: any) => <img src={src} alt={alt} {...props} />,
}));
// Leaflet and the rich-text editor need a real browser: neither is under test here.
vi.mock('next/dynamic', () => ({ default: () => () => null }));
vi.mock('@/app/components/carte/TerritoryMap', () => ({ default: () => null }));
vi.mock('@/app/hooks/useImageUpload', () => ({
  useImageUpload: () => ({ uploadImage: vi.fn(), isUploading: false, progress: 0 }),
}));
vi.mock('@/app/actions', () => ({
  updateWeekendPollAction: vi.fn(),
  getSaturdaySortieInfoAction: vi.fn(),
  deleteWeekendPollResponseAction: vi.fn(),
}));
vi.mock('@/app/admin/components/tours/adminTours', () => ({
  useAdminTours: () => ({ startGalerieTour: vi.fn() }),
}));

import AdminTopbar from '@/app/admin/components/AdminTopbar';
import TraceEditPage from '@/app/admin/traces/[id]/edit/page';
import ReviewTriageTab from '@/app/admin/logs/components/ReviewTriageTab';
import LogsTable from '@/app/admin/logs/components/LogsTable';
import AdminGalerieClient from '@/app/admin/galerie/AdminGalerieClient';
import TraceList from '@/app/features/traces/components/TraceList';
import ViewEquipmentPage from '@/app/admin/equipements/[id]/page';
import EditBlogPostPage from '@/app/admin/blog/[id]/edit/page';
import EditPollForm from '@/app/admin/sondages/[id]/edit/EditPollForm';
import AdminDeleteResponseButton from '@/app/admin/sondages/[id]/components/AdminDeleteResponseButton';

/** The rules the issue is about: unnamed buttons, links, fields and selects. */
const NAME_RULES = ['button-name', 'link-name', 'input-button-name', 'label', 'select-name'];

async function nameViolations(container: Element): Promise<string[]> {
  const results = await axe.run(container as HTMLElement, { runOnly: { type: 'rule', values: NAME_RULES } });
  return results.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 120)}`));
}

async function expectNamed(container: Element): Promise<void> {
  expect(await nameViolations(container)).toEqual([]);
}

describe('Back-office top bar', () => {
  beforeEach(() => {
    nav.pathname = '/admin';
  });

  function renderTopbar(): ReturnType<typeof render> {
    return render(
      <AdminTopbar
        isSidebarCollapsed={false}
        onToggleSidebar={vi.fn()}
        onOpenMobileSidebar={vi.fn()}
        onOpenCommandPalette={vi.fn()}
        onOpenHelpModal={vi.fn()}
        access={{ isAdmin: true, isOwner: false, sections: [] }}
      />
    );
  }

  it('announces the red « + » button as « Nouveau » even when its label is hidden on phones', () => {
    renderTopbar();
    expect(screen.getByRole('button', { name: 'Nouveau' })).toBeInTheDocument();
  });

  it('names every icon-only control of the bar', () => {
    renderTopbar();
    // « Rechercher » prints its text and the shortcut: the name starts with what is printed (WCAG 2.5.3).
    for (const name of [
      'Ouvrir le menu',
      'Replier la barre latérale',
      /^Rechercher/,
      'Guide et raccourcis d’administration',
    ]) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    expect(screen.getByRole('link', { name: /Voir le site/ })).toHaveAttribute('href', '/');
    expect(screen.getByRole('navigation', { name: 'Fil d’Ariane' })).toBeInTheDocument();
  });

  it('tells the state of the « Nouveau » menu', () => {
    renderTopbar();
    expect(screen.getByRole('button', { name: 'Nouveau' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('has no unnamed button or link', async () => {
    const { container } = renderTopbar();
    await expectNamed(container);
  });
});

describe('Route sheet editor (/admin/traces/[id]/edit)', () => {
  const trace = {
    id: 'trace_01',
    name: 'Boucle de Blanmont',
    start: 'Blanmont',
    end: 'Blanmont',
    distance: 95.4,
    elevation: 800,
    direction: 'Nord',
    surfaceType: 'route',
    roadCondition: 5,
    rating: '⭐⭐⭐',
    status: 'Done',
    description: 'Un classique.',
  };

  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => trace }))
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** A promise `use()` can read synchronously, as in the framework. */
  function resolvedParams(id: string): Promise<{ id: string }> {
    const value = { id };
    return Object.assign(Promise.resolve(value), { status: 'fulfilled' as const, value });
  }

  async function renderEditor(): Promise<ReturnType<typeof render>> {
    const view = render(<TraceEditPage params={resolvedParams('trace_01')} />);
    await screen.findByRole('heading', { name: 'Modifier le parcours' });
    return view;
  }

  it('announces every field with its visible label', async () => {
    await renderEditor();
    const textboxes: [RegExp, string][] = [
      [/Nom du parcours/, 'Boucle de Blanmont'],
      [/^Départ$/, 'Blanmont'],
      [/^Arrivée$/, 'Blanmont'],
      [/Description & remarques/, 'Un classique.'],
    ];
    for (const [label, value] of textboxes) {
      expect(screen.getByRole('textbox', { name: label })).toHaveValue(value);
    }
    expect(screen.getByRole('spinbutton', { name: 'Distance (km)' })).toHaveValue(95.4);
    expect(screen.getByRole('spinbutton', { name: 'Dénivelé positif (m D+)' })).toHaveValue(800);
    for (const label of ['Cap / Direction', 'Type de terrain', 'État revêtement (1–7)', 'Qualité (1 à 5)', 'Statut']) {
      expect(screen.getByRole('combobox', { name: label })).toBeInTheDocument();
    }
    expect(screen.getByLabelText('Dernière sortie')).toBeInTheDocument();
  });

  it('has no unnamed field, select or link', async () => {
    const { container } = await renderEditor();
    await expectNamed(container);
  });
});

function log(i: number): ActivityLog {
  return {
    id: `log_${i}`,
    timestamp: '2026-11-20T10:00:00.000Z',
    timestampMs: Date.parse('2026-11-20T10:00:00.000Z') + i,
    yearMonth: '2026-11',
    category: 'navigation',
    action: 'traces:gpx_download',
    title: `Téléchargement GPX ${i}`,
    severity: 'info',
    user: { isAuthenticated: false, userName: null },
    context: { path: '/traces/trace_01', ip: '194.154.xxx.xxx' },
  };
}

describe('Back-office logs', () => {
  const logs = Array.from({ length: 15 }, (_, i) => log(i + 1));

  function renderTriage(): ReturnType<typeof render> {
    return render(
      <ReviewTriageTab
        logs={logs}
        isLoading={false}
        isLive={false}
        onToggleLive={vi.fn()}
        onRefresh={vi.fn()}
        onUpdateReview={vi.fn(async () => {})}
        onBatchReview={vi.fn(async () => {})}
      />
    );
  }

  it('names the 15 row checkboxes after their entry, plus the select-all box', () => {
    renderTriage();
    for (let i = 1; i <= 15; i++) {
      expect(screen.getByRole('checkbox', { name: `Sélectionner Téléchargement GPX ${i}` })).toBeInTheDocument();
    }
    expect(screen.getByRole('checkbox', { name: 'Sélectionner tout' })).toBeInTheDocument();
    expect(screen.getAllByRole('checkbox')).toHaveLength(16);
  });

  it('names the triage filters and the row actions', () => {
    renderTriage();
    expect(screen.getByRole('textbox', { name: 'Rechercher dans la file de modération' })).toBeInTheDocument();
    for (const name of ['Filtrer par catégorie', 'Filtrer par gravité', 'Filtrer par profil utilisateur']) {
      expect(screen.getByRole('combobox', { name })).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: 'Rafraîchir la liste' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Marquer « Téléchargement GPX 1 » comme examiné' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Signaler « Téléchargement GPX 1 » pour enquête' })).toBeInTheDocument();
  });

  it('has no unnamed control in the triage tab', async () => {
    const { container } = renderTriage();
    await expectNamed(container);
  });

  it('has no unnamed control in the log table', async () => {
    const { container } = render(
      <LogsTable
        logs={logs}
        isLoading={false}
        isLive={false}
        onToggleLive={vi.fn()}
        onRefresh={vi.fn()}
      />
    );
    expect(screen.getByRole('textbox', { name: 'Rechercher dans les journaux' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Gravité :' })).toBeInTheDocument();
    await expectNamed(container);
  });
});

describe('Back-office gallery', () => {
  const albums = [
    { id: 'a1', title: 'Rentrée 2026', year: 2026, category: 'Sorties', coverUrl: '/a.jpg', photoCount: 12 },
    { id: 'a2', title: 'Ardennes 2025', year: 2025, category: 'Ardennes & Stages', coverUrl: '/b.jpg', photoCount: 30 },
  ] as never;

  it('names the search box and the season filter', () => {
    render(<AdminGalerieClient initialAlbums={albums} />);
    expect(screen.getByRole('textbox', { name: 'Rechercher un album' })).toBeInTheDocument();
    const season = screen.getByRole('group', { name: 'Filtrer par saison' });
    expect(within(season).getByRole('button', { name: 'Saison 2026' })).toBeInTheDocument();
  });

  it('has no unnamed control', async () => {
    const { container } = render(<AdminGalerieClient initialAlbums={albums} />);
    await expectNamed(container);
  });
});

describe('Route catalogue (/traces)', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/traces');
  });

  it('has no unnamed filter, toggle or link', async () => {
    const traces = [
      { id: 't1', name: 'Boucle', distance: 95, elevation: 476, surface: 'Road', quality: 3, description: '', direction: '↗ Nord Ouest', start: 'Blanmont', end: 'Blanmont', rating: '⭐⭐⭐' },
      { id: 't2', name: 'Pittoresque', distance: 189, elevation: 2501, surface: 'Road', quality: 3, description: '', direction: 'North', start: 'Achêne', end: 'Blanmont', rating: '⭐⭐⭐⭐' },
    ] as never;
    const { container } = render(<TraceList initialTraces={traces} />);
    await expectNamed(container);
  });
});

describe('Back-arrow links and delete buttons', () => {
  it('names the back link of the equipment sheet', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          id: 'eq-1', name: 'Maillot été', category: 'Maillot', description: '', price: 80,
          sizes: ['M'], stock: { M: 3 }, imageUrl: '/m.jpg', isAvailable: true,
        }),
      }))
    );
    const { container } = render(<ViewEquipmentPage />);
    await screen.findByRole('link', { name: 'Retour à la liste des équipements' });
    await expectNamed(container);
    vi.unstubAllGlobals();
  });

  it('names the back link of the article editor', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ title: 'Article', content: '' }) })));
    const value = { id: 'p1' };
    const params = Object.assign(Promise.resolve(value), { status: 'fulfilled' as const, value });
    const { container } = render(<EditBlogPostPage params={params} />);
    await screen.findByRole('link', { name: 'Retour à la liste des articles' });
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
    await expectNamed(container);
    vi.unstubAllGlobals();
  });

  it('names the back link of the poll editor', async () => {
    const poll = { id: 'poll1', weekendIsoDate: '2026-12-06', title: 'Weekend', status: 'active', customQuestions: [] } as unknown as WeekendPoll;
    const { container } = render(<EditPollForm poll={poll} />);
    expect(screen.getByRole('link', { name: 'Retour au sondage' })).toHaveAttribute('href', '/admin/sondages/poll1');
    await expectNamed(container);
  });

  it('names the delete-response button', async () => {
    const { container } = render(<AdminDeleteResponseButton pollId="poll1" memberId="m1" />);
    expect(screen.getByRole('button', { name: 'Supprimer cette réponse' })).toBeInTheDocument();
    await act(async () => {});
    await expectNamed(container);
  });
});