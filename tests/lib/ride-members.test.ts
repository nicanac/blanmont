import { describe, expect, it } from 'vitest';
import { withMemberIds } from '@/app/lib/ride-members';
import { memberRodeRide } from '@/app/lib/ride-review';
import { rideRiders } from '@/app/lib/ride-kudos';

const members = [
  { id: 'member_nico', name: 'Nicolas Bruyère', firstName: 'Nicolas', lastName: 'Bruyère' },
  { id: 'member_ana', name: 'Ana Dubois' },
];
const sheet = (name: string, group = 'A') => ({ memberId: `entry_${name}`, name, group, markedAt: 'x' });

describe('withMemberIds', () => {
  it('re-keys a sheet check-in (/leaderboard id) to the member of the same name, accents and case ignored', () => {
    const attendance = {
      members: { entry_1: { ...sheet('nicolas bruyere'), memberId: 'entry_1' } },
      pollPrefill: { at: 't', by: 'Capitaine', memberIds: {} },
    };
    const result = withMemberIds(attendance, members);
    expect(result.members).toEqual({
      member_nico: { memberId: 'member_nico', name: 'nicolas bruyere', group: 'A', markedAt: 'x' },
    });
    expect(result.pollPrefill).toBe(attendance.pollPrefill);
  });

  it('keeps entries already under a member id, and drops the sheet copy of the same rider', () => {
    const own = { memberId: 'member_ana', name: 'Ana Dubois', group: 'B', markedAt: 'y' };
    const result = withMemberIds(
      { members: { entry_9: sheet('Ana Dubois', 'A'), member_ana: own } },
      members
    );
    expect(result.members).toEqual({ member_ana: own });
  });

  it('leaves an entry alone when no member, or two members, carry its name', () => {
    const twins = [...members, { id: 'member_ana2', name: 'Ana Dubois' }];
    const attendance = { members: { entry_x: sheet('Ana Dubois'), entry_y: sheet('Inconnu') } };
    expect(withMemberIds(attendance, twins)).toBe(attendance);
  });

  it('returns the record unchanged without members or check-ins', () => {
    expect(withMemberIds(null, members)).toBeNull();
    const empty = { members: { entry_1: sheet('Nicolas Bruyère') } };
    expect(withMemberIds(empty, [])).toBe(empty);
  });

  it('makes a sheet-ticked member a rider after the poll pre-check (the « Coureur du jour » regression)', () => {
    const attendance = {
      members: { entry_1: sheet('Nicolas Bruyère'), entry_2: sheet('Ana Dubois') },
      pollPrefill: { at: 't', by: 'Capitaine', memberIds: {} },
    };
    expect(memberRodeRide('member_nico', attendance, [])).toBe(false);
    const fixed = withMemberIds(attendance, members);
    expect(memberRodeRide('member_nico', fixed, [])).toBe(true);
    expect(rideRiders(fixed).map((r) => r.memberId)).toEqual(['member_ana', 'member_nico']);
  });
});
