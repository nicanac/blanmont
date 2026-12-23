import { memberCotisationState } from '@/app/lib/member-pass';
import type { Segment } from '@/app/components/carte/SegmentBar';

/** The fields of a member the directory summary reads. */
export interface CotisationSource {
  cotisation2026Status?: string | null;
  cotisation2026PaidAt?: string | null;
  iceContactPhone?: string | null;
  badge?: { epoch?: number } | null;
  tagEpoch?: number | null;
}

export interface MembersCoverage {
  total: number;
  paid: number;
  pending: number;
  honorary: number;
  exempt: number;
  withIce: number;
  withBadge: number;
}

/**
 * Cotisation split and safety coverage of the directory. No status, « pending » or a payment
 * for an earlier season is still to pay; a badge counts while its epoch is the member's current one (a revoked
 * badge is gone). Every member lands in exactly one cotisation share.
 */
export function membersCoverage(members: ReadonlyArray<CotisationSource>): MembersCoverage {
  const out: MembersCoverage = { total: 0, paid: 0, pending: 0, honorary: 0, exempt: 0, withIce: 0, withBadge: 0 };
  for (const m of members) {
    out.total += 1;
    switch (memberCotisationState(m)) {
      case 'a-jour':
        out.paid += 1;
        break;
      case 'honneur':
        out.honorary += 1;
        break;
      case 'non-affilie':
        out.exempt += 1;
        break;
      default:
        out.pending += 1;
    }
    if (m.iceContactPhone) out.withIce += 1;
    if (m.badge && (m.badge.epoch ?? 0) === (m.tagEpoch ?? 0)) out.withBadge += 1;
  }
  return out;
}

/** The cotisation shares as SegmentBar segments, in the order of the directory's sort. */
export function cotisationSegments(c: MembersCoverage): Segment[] {
  return [
    { key: 'paid', label: 'À jour', value: c.paid, ink: 'vert' },
    { key: 'honorary', label: 'Membre d’honneur', value: c.honorary, ink: 'hydro' },
    { key: 'exempt', label: 'Non affilié', value: c.exempt, ink: 'ink-3' },
    { key: 'pending', label: 'En attente', value: c.pending, ink: 'ambre' },
  ];
}
