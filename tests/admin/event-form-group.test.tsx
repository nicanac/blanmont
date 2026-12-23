/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import EventFormFields, { EMPTY_EVENT_FORM } from '@/app/admin/events/components/EventFormFields';

vi.mock('@/app/admin/events/components/EventTraceFields', () => ({ default: () => null }));

describe('EventFormFields group', () => {
  it('shows the stored group of an imported ride instead of an empty choice', () => {
    render(<EventFormFields value={{ ...EMPTY_EVENT_FORM, group: 'Tous groupes' }} onChange={vi.fn()} traces={[]} onTracesChange={vi.fn()} />);
    expect(screen.getByLabelText('Groupe')).toHaveTextContent('Tous groupes');
  });
});
