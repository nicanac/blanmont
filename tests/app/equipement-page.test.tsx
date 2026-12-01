import { describe, it, expect, vi } from 'vitest';

vi.mock('@/app/lib/auth/session', () => ({ getSessionUser: vi.fn() }));
vi.mock('@/app/lib/firebase/equipment', () => ({ getEquipmentLive: vi.fn() }));
vi.mock('@/app/lib/firebase/equipment-campaigns', () => ({ getOpenCampaign: vi.fn() }));
vi.mock('@/app/lib/firebase/payment-settings', () => ({ getPaymentSettings: vi.fn() }));
vi.mock('@/app/components/carte/SheetHeader', () => ({ SheetHeader: () => null }));
vi.mock('./EquipmentCatalogue', () => ({ default: () => null }));

import { metadata } from '@/app/(public)/le-club/equipement/page';

describe('/le-club/equipement page', () => {
  it('carries its own title and description, not the generic site title (#313)', () => {
    expect(metadata.title).toBe('Équipement officiel');
    expect(String(metadata.description)).toMatch(/maillots/i);
  });
});
