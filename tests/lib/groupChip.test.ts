import { describe, it, expect } from 'vitest';
import { groupChip } from '@/app/lib/groupChip';
import type { GroupSettings } from '@/app/constants/groups';

const SETTINGS: GroupSettings = {
  groups: [
    { code: 'A', label: 'GR1', aliases: ['A-'] },
    { code: 'B', label: 'GR2' },
    { code: 'BC', label: 'GR3' },
    { code: 'C', label: 'GR4' },
    { code: 'VTT', label: 'VTT' },
  ],
};

describe('groupChip (#328)', () => {
  it('names the group from the settings and prints its pace from PACE_GROUPS', () => {
    expect(groupChip('A', SETTINGS).label).toBe('GR1 (>\u00a030\u00a0km/h)');
    expect(groupChip('B', SETTINGS).label).toBe('GR2 (25–28\u00a0km/h)');
    expect(groupChip('C', SETTINGS).label).toBe('GR4 (<\u00a025\u00a0km/h)');
  });

  it('shows the pace of GR3 (code BC) like the others', () => {
    expect(groupChip('BC', SETTINGS).label).toBe('GR3 (24–27\u00a0km/h)');
  });

  it('follows a rename and a merged alias', () => {
    const renamed: GroupSettings = {
      groups: [{ code: 'A', label: 'Rapides', aliases: ['A-'] }, ...SETTINGS.groups.slice(1)],
    };
    expect(groupChip('A-', renamed).label).toBe('Rapides (>\u00a030\u00a0km/h)');
  });

  it('gives VTT its name without a km/h pace', () => {
    expect(groupChip('VTT', SETTINGS).label).toBe('VTT');
  });

  it('uses the spot inks of the legend and no stock Tailwind colour', () => {
    expect(groupChip('A', SETTINGS).classes).toContain('bg-brand-tint');
    expect(groupChip('B', SETTINGS).classes).toContain('ambre');
    expect(groupChip('BC', SETTINGS).classes).toContain('ambre');
    expect(groupChip('C', SETTINGS).classes).toContain('bistre');
    for (const code of ['A', 'B', 'BC', 'C', 'VTT', 'X']) {
      expect(groupChip(code, SETTINGS).classes).not.toMatch(/rose-|blue-|emerald-|amber-|sky-/);
    }
  });

  it('falls back to the stored value on an unknown code', () => {
    expect(groupChip('Z', SETTINGS).label).toBe('Z');
    expect(groupChip(undefined, SETTINGS).label).toBe('');
  });
});
