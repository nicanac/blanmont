// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { orderPipeline } from '@/app/admin/commandes/components/order-pipeline';
import OrderPipeline from '@/app/admin/commandes/components/OrderPipeline';

const order = (status: 'pending' | 'paid' | 'confirmed' | 'delivered' | 'cancelled', totalPrice: number) => ({
  status,
  totalPrice,
});

describe('orderPipeline', () => {
  it('counts and sums each status in pipeline order, in cents', () => {
    const stages = orderPipeline([
      order('paid', 0.1),
      order('pending', 83),
      order('paid', 0.2),
      order('cancelled', 40),
    ]);
    expect(stages.map((s) => s.status)).toEqual(['pending', 'paid', 'delivered', 'cancelled']);
    expect(stages[0]).toEqual({ status: 'pending', count: 1, total: 83 });
    // 0.1 + 0.2 summed in cents is exactly 0.3.
    expect(stages[1]).toEqual({ status: 'paid', count: 2, total: 0.3 });
    expect(stages[2]).toEqual({ status: 'delivered', count: 0, total: 0 });
  });

  it('lists the old confirmed state only when an order still has it', () => {
    expect(orderPipeline([order('confirmed', 10)]).map((s) => s.status)).toContain('confirmed');
  });
});

describe('OrderPipeline', () => {
  it('reads the bar in words and gives each stage its count and euro total', () => {
    render(<OrderPipeline orders={[order('pending', 83), order('pending', 17), order('paid', 50)]} />);
    expect(
      screen.getByRole('img', {
        name: 'Commandes par statut : En attente de paiement 2 (67 %), Payée 1 (33 %)',
      })
    ).toBeInTheDocument();
    const pending = screen.getByText('En attente de paiement').closest('div') as HTMLElement;
    expect(pending.textContent?.replace(/\s/g, ' ')).toMatch(/2 · 100,00 €/);
  });

  it('draws nothing for an empty register', () => {
    const { container } = render(<OrderPipeline orders={[]} />);
    expect(container.firstChild).toBeNull();
  });
});
