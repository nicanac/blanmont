/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => '/admin/equipements/new' }));
vi.mock('@/app/hooks/useImageUpload', () => ({
  useImageUpload: () => ({ uploadImage: vi.fn(), isUploading: false, progress: null, error: null }),
}));

import EquipmentForm from '@/app/admin/equipements/components/EquipmentForm';

const fetchMock = vi.fn();
const submit = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('EquipmentForm', () => {
  it('opens empty for a new article and posts it', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ id: 'new' }) });
    render(<EquipmentForm />);
    expect(screen.getByRole('heading', { level: 1, name: 'Ajouter un équipement' })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Nom du produit/), { target: { value: 'Bonnet hiver' } });
    fireEvent.change(screen.getByLabelText(/Prix/), { target: { value: '18' } });
    fireEvent.click(screen.getByRole('button', { name: 'Unique' }));
    submit(/Ajouter l’article/);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0];
    expect([url, init.method]).toEqual(['/api/admin/equipements', 'POST']);
    expect(JSON.parse(init.body)).toMatchObject({ name: 'Bonnet hiver', price: 18, sizes: ['Unique'], isAvailable: true });
    expect(await screen.findByText(/Équipement ajouté\./)).toBeInTheDocument();
  });

  it('asks for a size before saving', () => {
    render(<EquipmentForm />);
    fireEvent.change(screen.getByLabelText(/Nom du produit/), { target: { value: 'Bonnet' } });
    fireEvent.change(screen.getByLabelText(/Prix/), { target: { value: '18' } });
    submit(/Ajouter l’article/);
    expect(screen.getByRole('alert')).toHaveTextContent(/au moins une taille/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('loads and updates an existing article, and survives an emptied name field', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ name: 'Maillot', category: 'Maillot', price: 60, sizes: ['M'], stock: { M: 2 } }) });
    render(<EquipmentForm equipmentId="eq1" />);
    const name = await screen.findByLabelText(/Nom du produit/);
    fireEvent.change(name, { target: { value: '' } });
    expect(screen.queryByText('Cet équipement n’existe plus')).not.toBeInTheDocument();
    fireEvent.change(name, { target: { value: 'Maillot été' } });
    submit(/Enregistrer/);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock.mock.calls[1][0]).toBe('/api/admin/equipements/eq1');
    expect(fetchMock.mock.calls[1][1].method).toBe('PUT');
  });

  it('says so when the article does not exist', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 404, json: async () => ({}) });
    render(<EquipmentForm equipmentId="nope" />);
    expect(await screen.findByText('Cet équipement n’existe plus')).toBeInTheDocument();
  });
});
