import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockGetEquipmentById = vi.fn();
const mockGetEquipmentLive = vi.fn();
const mockGetOpenCampaign = vi.fn();
const mockGetSessionUser = vi.fn();
const mockGetPaymentSettings = vi.fn();
const mockNotFound = vi.fn(() => {
  throw new Error('NEXT_NOT_FOUND');
});

vi.mock('next/navigation', () => ({ notFound: () => mockNotFound() }));
vi.mock('@/app/lib/auth/session', () => ({ getSessionUser: () => mockGetSessionUser() }));
vi.mock('@/app/lib/firebase/equipment', () => ({
  getEquipmentById: (id: string) => mockGetEquipmentById(id),
  getEquipmentLive: () => mockGetEquipmentLive(),
}));
vi.mock('@/app/lib/firebase/equipment-campaigns', () => ({ getOpenCampaign: () => mockGetOpenCampaign() }));
vi.mock('@/app/lib/firebase/payment-settings', () => ({ getPaymentSettings: () => mockGetPaymentSettings() }));
vi.mock('@/app/components/carte/SheetHeader', () => ({ SheetHeader: () => null }));
vi.mock('@/app/components/shop/ProductDetail', () => ({ default: () => null }));

import EquipementDetailPage, { generateMetadata } from '@/app/(public)/le-club/equipement/[id]/page';

const jersey = {
  id: 'j1',
  name: 'Maillot été',
  category: 'Maillot',
  description: 'Maillot léger. Code: MaiEte',
  price: 79.5,
  imageUrl: '',
  isAvailable: true,
  sizes: ['S', 'M', 'L'],
  stock: { S: 0, M: 2, L: 3 },
};

beforeEach(() => {
  vi.clearAllMocks();
  mockGetEquipmentById.mockResolvedValue(jersey);
  mockGetEquipmentLive.mockResolvedValue([jersey]);
  mockGetOpenCampaign.mockResolvedValue(null);
  mockGetSessionUser.mockResolvedValue(null);
  mockGetPaymentSettings.mockResolvedValue(null);
});

describe('/le-club/equipement/[id] page', () => {
  it('generates product-specific metadata with cleaned description', async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ id: 'j1' }) });
    expect(meta.title).toBe('Maillot été · Équipement');
    // A short product text is completed with the club line, so the snippet is not two words.
    expect(String(meta.description)).toBe(
      'Maillot léger. Tenue officielle du CC Saint-Martin Blanmont, commandée par le club.'
    );
  });

  it('returns fallback metadata when the product does not exist', async () => {
    mockGetEquipmentById.mockResolvedValue(null);
    const meta = await generateMetadata({ params: Promise.resolve({ id: 'missing' }) });
    expect(meta.title).toBe('Article introuvable');
  });

  it('calls notFound() when rendering a missing article', async () => {
    mockGetEquipmentLive.mockResolvedValue([]);
    mockGetEquipmentById.mockResolvedValue(null);
    await expect(EquipementDetailPage({ params: Promise.resolve({ id: 'missing' }) })).rejects.toThrow('NEXT_NOT_FOUND');
    expect(mockNotFound).toHaveBeenCalledTimes(1);
  });

  it('renders the product page when the article exists', async () => {
    const el = await EquipementDetailPage({ params: Promise.resolve({ id: 'j1' }) });
    expect(el).toBeTruthy();
    expect(mockNotFound).not.toHaveBeenCalled();
  });
});
