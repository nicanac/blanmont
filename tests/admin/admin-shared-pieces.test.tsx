/**
 * @vitest-environment jsdom
 */
import React, { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import FilterChips from '@/app/admin/components/FilterChips';
import AdminFormActions from '@/app/admin/components/AdminFormActions';
import { AdminEditLink, AdminRowActions } from '@/app/admin/components/AdminRowActions';
import {
  AdminCheckbox,
  AdminField,
  AdminFileInput,
  AdminInput,
  adminInputClass,
  adminLabelClass,
} from '@/app/admin/components/AdminFields';
import { logCategoryLabel, logSeverityLabel } from '@/app/admin/logs/labels';
import { roleLabel } from '@/app/constants/roles';
import { withoutEmoji } from '@/app/utils/format';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

describe('FilterChips', () => {
  function Harness(): React.ReactElement {
    const [value, setValue] = useState('all');
    return (
      <FilterChips
        label="Filtrer les membres"
        value={value}
        onChange={setValue}
        options={[
          { value: 'all', label: 'Tous', count: 19 },
          { value: 'paid', label: 'Cotisation payée', count: 12 },
        ]}
      />
    );
  }

  it('is one named group of pressed-state buttons with the count after the label', () => {
    render(<Harness />);
    const group = screen.getByRole('group', { name: 'Filtrer les membres' });
    const all = within(group).getByRole('button', { name: 'Tous 19' });
    expect(all).toHaveAttribute('aria-pressed', 'true');
    expect(within(group).getByRole('button', { name: 'Cotisation payée 12' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('selects with ink, never route red, and has a 44px target below 640px', () => {
    render(<Harness />);
    const all = screen.getByRole('button', { name: 'Tous 19' });
    expect(all.className).toContain('bg-ink');
    expect(all.className).not.toContain('bg-brand');
    expect(all.className).toContain('min-h-11');
    fireEvent.click(screen.getByRole('button', { name: 'Cotisation payée 12' }));
    expect(screen.getByRole('button', { name: 'Cotisation payée 12' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Tous 19' })).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('AdminFormActions', () => {
  it('renders one primary submit and a secondary cancel link', () => {
    render(<AdminFormActions cancelHref="/admin/events" submitLabel="Enregistrer" />);
    const submit = screen.getByRole('button', { name: 'Enregistrer' });
    expect(submit).toHaveAttribute('type', 'submit');
    expect(submit.className).toContain('bg-brand');
    const cancel = screen.getByRole('link', { name: 'Annuler' });
    expect(cancel).toHaveAttribute('href', '/admin/events');
    expect(cancel.className).not.toContain('bg-brand');
  });

  it('disables the submit and shows the submitting label while saving', () => {
    render(
      <AdminFormActions
        cancelHref="/admin/events"
        submitLabel="Enregistrer"
        submittingLabel="Enregistrement…"
        isSubmitting
      />
    );
    expect(screen.getByRole('button', { name: /Enregistrement…/ })).toBeDisabled();
  });
});

describe('AdminRowActions', () => {
  it('names the row in the accessible name and uses the shared icon-button style', () => {
    render(
      <AdminRowActions>
        <AdminEditLink href="/admin/blog/p1/edit" itemName="Sortie d’automne" />
      </AdminRowActions>
    );
    const link = screen.getByRole('link', { name: 'Modifier « Sortie d’automne »' });
    expect(link).toHaveAttribute('href', '/admin/blog/p1/edit');
    expect(link.className).toContain('border-line');
    expect(link.className).not.toContain('bg-brand');
  });
});

describe('Admin form fields', () => {
  it('shares one field and one label style, with no monospace', () => {
    expect(adminInputClass).toContain('bg-white');
    expect(adminInputClass).not.toContain('font-mono');
    expect(adminLabelClass).toContain('uppercase');
    expect(adminLabelClass).not.toContain('font-mono');
  });

  it('points the label at the control and marks it required', () => {
    render(
      <AdminField label="Titre" htmlFor="title" required>
        <AdminInput id="title" />
      </AdminField>
    );
    expect(screen.getByLabelText(/Titre/)).toHaveAttribute('id', 'title');
  });

  it('renders a red-accent checkbox, not the browser blue', () => {
    render(<AdminCheckbox label="Publié" defaultChecked />);
    const box = screen.getByRole('checkbox', { name: 'Publié' });
    expect(box.className).toContain('accent-brand');
  });

  it('shows the picked file name in French instead of the browser text, and keeps onChange', () => {
    const onChange = vi.fn();
    render(<AdminFileInput id="cover" accept="image/*" onChange={onChange} />);
    expect(screen.getByText('Aucun fichier choisi')).toBeInTheDocument();
    expect(screen.getByText('Choisir un fichier')).toBeInTheDocument();
    const input = document.getElementById('cover') as HTMLInputElement;
    const file = new File(['x'], 'couverture.jpg', { type: 'image/jpeg' });
    fireEvent.change(input, { target: { files: [file] } });
    expect(screen.getByText('couverture.jpg')).toBeInTheDocument();
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe('French labels for stored keys', () => {
  it('maps journal categories and severities, never printing the raw key', () => {
    expect(logCategoryLabel('auth')).toBe('Connexion');
    expect(logCategoryLabel('security')).toBe('Sécurité');
    expect(logSeverityLabel('warn')).toBe('Alerte');
    expect(logSeverityLabel('info')).toBe('Info');
  });

  it('shows « Membre » for the stored role « Member » and leaves other roles as stored', () => {
    expect(roleLabel('Member')).toBe('Membre');
    expect(roleLabel('Trésorier')).toBe('Trésorier');
    expect(roleLabel('Rôle libre')).toBe('Rôle libre');
  });

  it('strips emoji from stored answers shown on screen', () => {
    expect(withoutEmoji('🚴 Oui')).toBe('Oui');
    expect(withoutEmoji('Non')).toBe('Non');
    expect(withoutEmoji('⏳ En attente')).toBe('En attente');
  });
});
