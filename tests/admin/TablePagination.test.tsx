/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import TablePagination from '@/app/admin/components/TablePagination';
import type { TablePaging } from '@/app/admin/components/useTablePaging';

describe('TablePagination « Par page » selector (#514)', () => {
  it('opens the page-size menu outside its @container wrapper and updates the page size', async () => {
    const user = userEvent.setup();
    const set = vi.fn();
    const paging: TablePaging = { state: { page: 1, size: 10 }, set, firstPage: vi.fn() };
    const { container } = render(
      <section className="overflow-hidden">
        <TablePagination
          paging={paging}
          range={{ page: 1, pageCount: 5, first: 1, last: 10, total: 42 }}
          label="Pages de la bibliothèque"
        />
      </section>
    );

    const trigger = screen.getByRole('combobox', { name: 'Par page' });
    await user.click(trigger);

    const listbox = screen.getByRole('listbox');
    // Portaled to document.body so @container + overflow-hidden cannot clip it
    expect(container).not.toContainElement(listbox);
    expect(screen.getByRole('option', { name: '20' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: '50' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Tout' })).toBeInTheDocument();

    await user.click(screen.getByRole('option', { name: '20' }));
    expect(set).toHaveBeenCalledWith({ page: 1, size: 20 });
  });
});
