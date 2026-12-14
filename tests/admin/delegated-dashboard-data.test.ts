import { describe, it, expect, vi, beforeEach } from 'vitest';

const m = vi.hoisted(() => ({
  orders: vi.fn(),
  bank: vi.fn(),
  campaign: vi.fn(),
  payment: vi.fn(),
  equipment: vi.fn(),
  contacts: vi.fn(),
  affiliations: vi.fn(),
}));

vi.mock('@/app/lib/firebase/equipment-orders', () => ({
  getEquipmentOrders: m.orders,
  clubToday: () => '2026-12-07',
}));
vi.mock('@/app/lib/firebase/equipment-campaigns', () => ({ getOpenCampaign: m.campaign }));
vi.mock('@/app/lib/firebase/bank-transactions', () => ({ listBankTransactions: m.bank }));
vi.mock('@/app/lib/firebase/payment-settings', () => ({ getPaymentSettings: m.payment }));
vi.mock('@/app/lib/firebase/equipment', () => ({ getEquipmentLive: m.equipment }));
vi.mock('@/app/lib/firebase/contact-requests', () => ({ getContactRequests: m.contacts }));
vi.mock('@/app/lib/firebase/affiliation', () => ({ getAffiliationRequests: m.affiliations }));

import { loadDelegatedDashboardData } from '@/app/admin/lib/delegated-dashboard-data';

const NOW = new Date('2026-12-07T10:00:00Z');

describe('loadDelegatedDashboardData', () => {
  beforeEach(() => {
    Object.values(m).forEach((fn) => fn.mockReset());
    m.orders.mockResolvedValue([]);
    m.bank.mockResolvedValue([]);
    m.campaign.mockResolvedValue(null);
    m.payment.mockResolvedValue(null);
    m.equipment.mockResolvedValue([]);
    m.contacts.mockResolvedValue([]);
    m.affiliations.mockResolvedValue([]);
  });

  it('reads only the sources of the sections the role holds', async () => {
    const data = await loadDelegatedDashboardData(['contacts'], NOW);
    expect(data.treasury).toBeNull();
    expect(data.stock).toBeNull();
    expect(data.inbox).toEqual({ unreadCount: 0, latest: [] });
    expect(m.orders).not.toHaveBeenCalled();
    expect(m.bank).not.toHaveBeenCalled();
    expect(m.equipment).not.toHaveBeenCalled();
    expect(data.affiliations).toBeNull();
    expect(m.affiliations).not.toHaveBeenCalled();
  });

  it('builds the treasury from orders, bank and payment setup for commandes', async () => {
    m.orders.mockResolvedValue([
      { id: 'a', memberName: 'A', memberEmail: '', items: [], totalPrice: 83, status: 'pending', createdAt: '2026-12-01T00:00:00Z' },
    ]);
    const data = await loadDelegatedDashboardData(['commandes', 'equipements'], NOW);
    expect(data.treasury?.toCollect).toEqual({ cents: 8300, count: 1 });
    // No saved setup: no account, no deadline (a week then counts as late).
    expect(data.treasury?.hasBankAccount).toBe(false);
    expect(data.treasury?.deadlineDays).toBe(7);
    expect(data.stock).not.toBeNull();
    expect(m.contacts).not.toHaveBeenCalled();
  });

  it('drops a panel whose main read fails, and keeps the others', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    m.orders.mockRejectedValue(new Error('down'));
    m.bank.mockRejectedValue(new Error('down'));
    const data = await loadDelegatedDashboardData(['commandes', 'equipements'], NOW);
    expect(data.treasury).toBeNull();
    expect(data.stock).not.toBeNull();
    error.mockRestore();
  });

  it('reads the affiliation bulletins for a role holding the affiliations section', async () => {
    m.affiliations.mockResolvedValue([
      { id: 'n', status: 'new', applicant: { firstName: 'Lou', lastName: 'Renard' }, family: [], quote: { total: 6000 }, createdAt: '2026-12-06T09:00:00Z' },
      { id: 'c', status: 'confirmed', applicant: { firstName: 'A', lastName: 'B' }, family: [], quote: { total: 6000 }, createdAt: '2026-12-01T09:00:00Z' },
    ]);
    const data = await loadDelegatedDashboardData(['affiliations', 'contacts'], NOW);
    expect(data.affiliations).toMatchObject({ newCount: 1, paidCount: 0, awaitingCount: 1 });
    expect(data.affiliations?.oldest.map((r) => r.id)).toEqual(['n']);
    expect(m.orders).not.toHaveBeenCalled();
  });

  it('drops only the affiliation panel when its read fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    m.affiliations.mockRejectedValue(new Error('down'));
    const data = await loadDelegatedDashboardData(['affiliations', 'contacts'], NOW);
    expect(data.affiliations).toBeNull();
    expect(data.inbox).not.toBeNull();
    error.mockRestore();
  });
});
