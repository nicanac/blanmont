'use client';

import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  Filler,
} from 'chart.js';
import { CATEGORY_INKS, type ChartInk } from '@/app/lib/inks';
import { MONTHS_SHORT_FR } from '../StatsVisuals';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  Filler
);

export { MONTHS_SHORT_FR };

export const DAYS_FULL_FR = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
export const MONTHS_FULL_FR = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

export function formatShortDateFr(isoDate?: string, fallback: string = ''): string {
  if (!isoDate || !isoDate.includes('-')) return fallback;
  const parts = isoDate.split('-').map(Number);
  if (parts.length < 3 || isNaN(parts[1]) || isNaN(parts[2])) return fallback;
  const mIndex = parts[1] - 1;
  const monthName = MONTHS_SHORT_FR[mIndex] || '';
  return `${parts[2]} ${monthName}`;
}

export function formatFullDateFr(isoDate?: string, fallback: string = ''): string {
  if (!isoDate || !isoDate.includes('-')) return fallback;
  const parts = isoDate.split('-').map(Number);
  if (parts.length < 3) return fallback;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  if (isNaN(d.getTime())) return fallback;
  const dayName = DAYS_FULL_FR[d.getUTCDay()];
  const monthName = MONTHS_FULL_FR[parts[1] - 1];
  return `${dayName} ${parts[2]} ${monthName} ${parts[0]}`;
}

/**
 * Accessible name of a chart canvas: its title, then the series as « label valeur » pairs (at most 12),
 * so a screen reader gets what the picture shows.
 */
export function chartSummary(
  title: string,
  data: { labels?: unknown[]; datasets: { label?: string; data: unknown[] }[] }
): string {
  const labels = data.labels ?? [];
  const MAX_POINTS = 12;
  const parts = data.datasets.map((set) => {
    const present = set.data
      .map((value, i) => ({ value, label: labels[i] ?? i + 1 }))
      .filter((point) => point.value !== null && point.value !== undefined);
    const points = present.slice(0, MAX_POINTS).map((point) => `${point.label} ${point.value}`);
    const more = present.length > MAX_POINTS ? `, et ${present.length - MAX_POINTS} autres` : '';
    return `${set.label ? `${set.label} : ` : ''}${points.join(', ')}${more}`;
  });
  return `${title}. ${parts.join(' ; ') || 'Aucune donnée'}`;
}

/**
 * The map ink for each cycling group (design-system spot inks only), so every pace
 * group reads as a distinct, meaningful category.
 */
export function getGroupInk(name: string): ChartInk {
  const trimmed = (name || '').trim();
  const lower = trimmed.toLowerCase();

  if (lower.includes('vert')) return 'vert';
  if (lower.includes('bleu')) return 'hydro';
  if (lower.includes('jaune')) return 'ambre';
  if (lower.includes('rouge')) return 'brand';

  if (/^groupe\s*b\s*[\/-]?\s*c$/i.test(trimmed) || /^(bc|b\/c|b-c)$/i.test(trimmed)) return 'ambre';
  if (/^groupe\s*a\s*-$/i.test(trimmed) || /^a\s*-$/i.test(trimmed) || lower.includes('a-')) return 'bistre';
  if (/^groupe\s*v(?:tt)?$/i.test(trimmed) || /^(v|vtt)$/i.test(trimmed) || lower.includes('vtt')) return 'vert';
  if (lower.includes('gravel')) return 'bistre';
  if (/^groupe\s*a$/i.test(trimmed) || /^a$/i.test(trimmed)) return 'brand';
  if (/^groupe\s*b$/i.test(trimmed) || /^b$/i.test(trimmed)) return 'hydro';
  if (/^groupe\s*c$/i.test(trimmed) || /^c$/i.test(trimmed)) return 'ink-2';
  if (/^groupe\s*j$/i.test(trimmed) || /^j$/i.test(trimmed)) return 'ambre';
  if (/^groupe\s*r$/i.test(trimmed) || /^r$/i.test(trimmed)) return 'brand';

  if (/\bvtt\b/i.test(trimmed)) return 'vert';
  if (/\b(?:groupe\s+)?a-\b/i.test(trimmed)) return 'bistre';
  if (/\b(?:groupe\s+)?bc\b/i.test(trimmed)) return 'ambre';
  if (/\b(?:groupe\s+)?a\b/i.test(trimmed)) return 'brand';
  if (/\b(?:groupe\s+)?b\b/i.test(trimmed)) return 'hydro';
  if (/\b(?:groupe\s+)?c\b/i.test(trimmed)) return 'ink-2';

  return 'ink-3';
}

/**
 * Ensures that every group in a displayed dataset receives a unique, distinct ink
 * so no two groups collide visually in charts or legends.
 */
export function resolveGroupInks(groups: Array<{ group: string }>): Map<string, ChartInk> {
  const assigned = new Map<string, ChartInk>();
  const used = new Set<ChartInk>();

  groups.forEach((g) => {
    const preferred = getGroupInk(g.group);
    const ink = used.has(preferred)
      ? (CATEGORY_INKS.find((c) => !used.has(c)) ?? preferred)
      : preferred;
    assigned.set(g.group, ink);
    used.add(ink);
  });

  return assigned;
}
