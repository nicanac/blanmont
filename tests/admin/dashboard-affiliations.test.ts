import { beforeEach, describe, expect, it, vi } from 'vitest';

// Outside Next there is no incremental cache: cached loaders run straight through.
vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn, revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

import {
  createAffiliationRequest,
  resetAffiliationMockStore,
  setAffiliationRequestStatus,
} from '@/app/lib/firebase/affiliation';
import { defaultAffiliationConfig } from '@/app/lib/affiliation/config';
import { loadAdminDashboardData } from '@/app/admin/lib/dashboard-data';

// No NEXT_PUBLIC_FIREBASE_API_KEY in tests: every store runs on its in-memory mock.

const bulletin = (firstName: string) => ({
  applicant: { firstName, lastName: 'Dupont', email: `${firstName.toLowerCase()}@example.be`, membershipType: 'member' as const },
  family: [],
  jerseys: 0,
  parentalConsent: false,
}) as unknown as Parameters<typeof createAffiliationRequest>[1];

describe('QG ledger: affiliation bulletins', () => {
  beforeEach(() => resetAffiliationMockStore());

  it('warns about new and paid bulletins, not about those waiting for the applicant or closed', async () => {
    const config = defaultAffiliationConfig(2027);
    const before = await loadAdminDashboardData();
    expect(before.todoLedger.find((r) => r.key === 'affiliations')).toBeUndefined();

    await createAffiliationRequest(config, bulletin('Ana'));
    const paid = await createAffiliationRequest(config, bulletin('Ben'));
    await setAffiliationRequestStatus(paid.id, 'paid');
    const confirmed = await createAffiliationRequest(config, bulletin('Cleo'));
    await setAffiliationRequestStatus(confirmed.id, 'confirmed');
    const rejected = await createAffiliationRequest(config, bulletin('Dan'));
    await setAffiliationRequestStatus(rejected.id, 'rejected');

    const after = await loadAdminDashboardData();
    const row = after.todoLedger.find((r) => r.key === 'affiliations');
    expect(row).toMatchObject({
      count: 2,
      label: 'bulletins d’affiliation à traiter',
      href: '/admin/affiliations',
      ageLabel: 'aujourd’hui',
    });
    expect(after.actionableCount).toBe(before.actionableCount + 2);
  });
});
