/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { Select, filterOptions, normalizeText, optionsFromChildren } from '@/app/components/ui/Select';

const traces = [
  { value: '', label: 'Aucune trace du catalogue' },
  { value: 't1', label: 'Boucle de la Dyle · 85 km' },
  { value: 't2', label: 'Été en Hesbaye · 105 km' },
  { value: 't3', label: 'Gravel du Bois de Buis · 62 km' },
  { value: 't4', label: 'Sortie du samedi, Marche-les-Dames · 120 km' },
  { value: 't5', label: 'Pavés de Flandre · 140 km' },
  { value: 't6', label: 'Vallée de la Gette · 70 km' },
];

const trigger = (): HTMLElement => screen.getByRole('combobox', { name: 'Trace' });
const optionNames = (): string[] => screen.getAllByRole('option').map((o) => o.textContent ?? '');

function Traces(props: Partial<React.ComponentProps<typeof Select>> = {}): React.ReactElement {
  return (
    <>
      <label htmlFor="trace">Trace</label>
      <Select id="trace" options={traces} {...props} />
    </>
  );
}

describe('Select helpers', () => {
  it('normalizes case and accents', () => {
    expect(normalizeText('Été à Waterloo')).toBe('ete a waterloo');
  });

  it('matches every typed word, accent-blind, label-first matches before the rest', () => {
    expect(filterOptions(traces, 'ete').map((o) => o.value)).toEqual(['t2']);
    expect(filterOptions(traces, 'sa mar').map((o) => o.value)).toEqual(['t4']);
    // "g": label starting with it, then a word starting with it, then anywhere ("catalogue")
    expect(filterOptions(traces, 'g').map((o) => o.value)).toEqual(['t3', 't6', '']);
    expect(filterOptions(traces, '')).toBe(traces);
    expect(filterOptions(traces, 'zzz')).toEqual([]);
  });

  it('reads <option>, <optgroup>, fragments and arrays', () => {
    const out = optionsFromChildren(
      <>
        <option value="">Choisir</option>
        <optgroup label="Groupes">
          {['A', 'B'].map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </optgroup>
        {false && <option value="x">never</option>}
        <option>Sans valeur</option>
        <option value="off" disabled>
          Désactivée
        </option>
      </>
    );
    expect(out).toEqual([
      { value: '', label: 'Choisir', group: undefined, disabled: undefined },
      { value: 'A', label: 'A', group: 'Groupes', disabled: undefined },
      { value: 'B', label: 'B', group: 'Groupes', disabled: undefined },
      { value: 'Sans valeur', label: 'Sans valeur', group: undefined, disabled: undefined },
      { value: 'off', label: 'Désactivée', group: undefined, disabled: true },
    ]);
  });
});

describe('Select', () => {
  it('is a labelled combobox that shows the chosen option', () => {
    render(<Traces defaultValue="t3" />);
    expect(trigger()).toHaveTextContent('Gravel du Bois de Buis · 62 km');
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('shows the first option like a native select when nothing is chosen', () => {
    render(<Traces />);
    expect(trigger()).toHaveTextContent('Aucune trace du catalogue');
  });

  it('opens with all options and a focused search field when the list is long', async () => {
    const user = userEvent.setup();
    render(<Traces />);
    await user.click(trigger());
    expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    expect(optionNames()).toHaveLength(7);
    const search = screen.getByRole('combobox', { name: 'Rechercher…' });
    expect(search).toHaveFocus();
    expect(search.closest('.sr-only')).toBeNull();
  });

  it('finds a trace by typing, ignoring case and accents', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Traces onChange={onChange} />);
    await user.click(trigger());
    await user.type(screen.getByRole('combobox', { name: 'Rechercher…' }), 'ETE hes');
    expect(optionNames()).toEqual(['Été en Hesbaye · 105 km']);
    expect(screen.getByRole('status')).toHaveTextContent('1 résultat');
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ target: expect.objectContaining({ value: 't2' }) }));
    expect(trigger()).toHaveTextContent('Été en Hesbaye · 105 km');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(trigger()).toHaveFocus();
  });

  it('says so when nothing matches, and clears the search', async () => {
    const user = userEvent.setup();
    render(<Traces />);
    await user.click(trigger());
    await user.type(screen.getByRole('combobox', { name: 'Rechercher…' }), 'zzz');
    expect(screen.getByText(/Aucun résultat pour/)).toHaveTextContent('« zzz »');
    await user.click(screen.getByRole('button', { name: 'Effacer la recherche' }));
    expect(optionNames()).toHaveLength(7);
  });

  it('opens already filtered when a letter is typed on the closed trigger', async () => {
    const user = userEvent.setup();
    render(<Traces />);
    trigger().focus();
    await user.keyboard('p');
    expect(optionNames()).toEqual(['Pavés de Flandre · 140 km']);
  });

  it('moves with the arrow keys, skips disabled options, picks with Enter', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <>
        <label htmlFor="g">Groupe</label>
        <Select id="g" defaultValue="a" onValueChange={onValueChange}>
          <option value="a">A</option>
          <option value="b" disabled>
            B
          </option>
          <option value="c">C</option>
        </Select>
      </>
    );
    const t = screen.getByRole('combobox', { name: 'Groupe' });
    t.focus();
    await user.keyboard('{ArrowDown}');
    const list = screen.getByRole('listbox');
    expect(within(list).getByRole('option', { name: 'A' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onValueChange).toHaveBeenCalledWith('c');
    expect(t).toHaveTextContent('C');
  });

  it('closes on Escape without closing a dialog around it, and on an outside press', async () => {
    const user = userEvent.setup();
    const onDialogKey = vi.fn();
    render(
      <div onKeyDown={onDialogKey}>
        <Traces />
        <button type="button">Dehors</button>
      </div>
    );
    await user.click(trigger());
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(onDialogKey).not.toHaveBeenCalled();
    expect(trigger()).toHaveFocus();

    await user.click(trigger());
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Dehors' }));
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('groups options under their heading and keeps the group while searching', async () => {
    const user = userEvent.setup();
    render(
      <>
        <label htmlFor="g">Groupe</label>
        <Select id="g" searchable>
          <option value="">Choisir</option>
          <optgroup label="Groupes">
            <option value="A">A</option>
            <option value="B">B</option>
          </optgroup>
          <optgroup label="Distances">
            <option value="60">60 km</option>
          </optgroup>
        </Select>
      </>
    );
    await user.click(screen.getByRole('combobox', { name: 'Groupe' }));
    expect(screen.getByRole('group', { name: 'Groupes' })).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Distances' })).getAllByRole('option')).toHaveLength(1);
    await user.type(screen.getByRole('combobox', { name: 'Rechercher…' }), 'km');
    expect(screen.queryByRole('group', { name: 'Groupes' })).toBeNull();
    expect(screen.getByRole('group', { name: 'Distances' })).toBeInTheDocument();
  });

  it('keeps the search field out of short lists but still filters on typing', async () => {
    const user = userEvent.setup();
    render(
      <>
        <label htmlFor="s">Trier par</label>
        <Select id="s" defaultValue="recent">
          <option value="recent">Plus récentes</option>
          <option value="old">Plus anciennes</option>
          <option value="photos">Plus de photos</option>
        </Select>
      </>
    );
    await user.click(screen.getByRole('combobox', { name: 'Trier par' }));
    expect(screen.getByRole('combobox', { name: 'Rechercher…' }).closest('.sr-only')).not.toBeNull();
    await user.keyboard('anc');
    expect(optionNames()).toEqual(['Plus anciennes']);
  });

  it('carries its value into a form and back to the initial one on reset', () => {
    render(
      <form data-testid="f">
        <label htmlFor="trace">Trace</label>
        <Select id="trace" name="traceId" options={traces} defaultValue="t5" />
      </form>
    );
    const form = screen.getByTestId('f') as HTMLFormElement;
    expect(new FormData(form).get('traceId')).toBe('t5');
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole('option', { name: /Dyle/ }));
    expect(new FormData(form).get('traceId')).toBe('t1');
    fireEvent.reset(form);
    expect(new FormData(form).get('traceId')).toBe('t5');
    expect(trigger()).toHaveTextContent('Pavés de Flandre');
  });

  it('does not submit the form on Enter and refuses a required empty value', () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    render(
      <form onSubmit={onSubmit} data-testid="f">
        <label htmlFor="trace">Trace</label>
        <Select id="trace" name="traceId" required options={traces} value="" onChange={() => undefined} />
        <button type="submit">Envoyer</button>
      </form>
    );
    fireEvent.click(trigger());
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Enter' });
    expect(onSubmit).not.toHaveBeenCalled();
    expect(trigger()).toHaveAttribute('aria-required', 'true');
  });

  it('is controlled: shows the value it is given and reports changes without storing them', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Traces value="t6" onChange={onChange} />);
    expect(trigger()).toHaveTextContent('Vallée de la Gette');
    await user.click(trigger());
    await user.click(screen.getByRole('option', { name: /Dyle/ }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(trigger()).toHaveTextContent('Vallée de la Gette');
  });

  it('does not open when disabled', async () => {
    const user = userEvent.setup();
    render(<Traces disabled />);
    await user.click(trigger());
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(trigger()).toBeDisabled();
  });

  it('opens inside a native dialog (portaled to the dialog top layer, not behind its backdrop)', async () => {
    const user = userEvent.setup();
    render(
      <dialog open data-testid="dlg">
        <Traces />
      </dialog>
    );
    await user.click(trigger());
    expect(screen.getByTestId('dlg')).toContainElement(screen.getByRole('listbox'));
  });

  it('portals outside @container / overflow-hidden wrappers so position:fixed is never clipped (#514)', async () => {
    const user = userEvent.setup();
    render(
      <section data-testid="clipped" className="overflow-hidden">
        <div className="@container">
          <Traces />
        </div>
      </section>
    );
    await user.click(trigger());
    const listbox = screen.getByRole('listbox');
    expect(screen.getByTestId('clipped')).not.toContainElement(listbox);
    expect(document.body).toContainElement(listbox);
  });
});
