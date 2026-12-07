'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { autoUpdate, flip, offset, shift, size, useFloating } from '@floating-ui/react-dom';
import { CheckIcon, ChevronDownIcon, MagnifyingGlassIcon, XMarkIcon } from '@heroicons/react/20/solid';
import { cn } from '@/app/utils/cn';
import { fieldClass } from './Field';

/**
 * The one dropdown of the app: a searchable combobox that replaces every native `<select>`.
 *
 * - Same call shape as `<select>`: `<option>` / `<optgroup>` children (or an `options` array),
 *   `value` / `defaultValue`, `onChange(e)` with `e.target.value` and `e.target.name`, `name`
 *   (a hidden input carries the value into a `<form>` / FormData), `required`, `disabled`.
 * - Search: a list of more than `SEARCH_FROM` options shows a search field; a shorter one filters
 *   too (just type) without the field. Matching ignores case and accents ("ete" finds "Été") and
 *   every typed word must match ("sa mar" finds "Sortie du samedi, Marche").
 * - Keyboard: on the trigger ↑ ↓ Enter Space open the list and any letter opens it already
 *   filtered; in the list ↑ ↓ Home End PgUp PgDn move, Enter picks, Esc closes (and never closes a
 *   dialog around it), Tab leaves.
 * - Panel: positioned by Floating UI (flips above near the bottom edge, never wider than the
 *   screen), `position: fixed` portaled to `document.body` (or the enclosing `<dialog>` top layer)
 *   so `@container`, `overflow: hidden` or transforms cannot trap or clip it. Paper sheet with a
 *   hairline and the menu shadow, plotted in with the sheet easing (`select-panel-in`, motion opt-in only).
 */

/** From this many options the search field is printed; below, typing still filters. */
export const SEARCH_FROM = 6;

export interface SelectOption {
  value: string;
  label: string;
  /** Second line under the label, searched too. */
  description?: string;
  /** Heading of the group this option belongs to (options of a group stay together). */
  group?: string;
  disabled?: boolean;
  /** Extra words that find this option without being printed. */
  keywords?: string;
}

/** What `onChange` receives: the part of a DOM change event the forms of the app read. */
export interface SelectChangeEvent {
  type: 'change';
  target: { id: string; name: string; value: string };
  currentTarget: { id: string; name: string; value: string };
}

export interface SelectProps {
  id?: string;
  name?: string;
  /** Controlled value. */
  value?: string | number;
  /** Initial value when uncontrolled (the first option when absent, like a native select). */
  defaultValue?: string | number;
  onChange?: (event: SelectChangeEvent) => void;
  onValueChange?: (value: string) => void;
  /** Options as data; combined with any `<option>` children. */
  options?: SelectOption[];
  /** `<option>` / `<optgroup>` elements (fragments and arrays included). */
  children?: React.ReactNode;
  /** Shown when no option matches the value. */
  placeholder?: string;
  searchPlaceholder?: string;
  /** Force the search field on or off; absent = from `SEARCH_FROM` options. */
  searchable?: boolean;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  /** Extra classes of the floating panel. */
  panelClassName?: string;
  title?: string;
  autoFocus?: boolean;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean | 'true' | 'false';
  'data-testid'?: string;
}

/* ───────────────────────── options from children ───────────────────────── */

function textOf(node: React.ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) return textOf(node.props.children);
  return '';
}

/** Flattens `<option>`, `<optgroup>`, fragments and arrays into option data, in document order. */
export function optionsFromChildren(children: React.ReactNode, group?: string): SelectOption[] {
  const out: SelectOption[] = [];
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    const props = child.props as {
      value?: string | number;
      label?: string;
      disabled?: boolean;
      hidden?: boolean;
      children?: React.ReactNode;
    };
    if (child.type === React.Fragment) {
      out.push(...optionsFromChildren(props.children, group));
    } else if (child.type === 'optgroup') {
      out.push(...optionsFromChildren(props.children, props.label));
    } else if (child.type === 'option') {
      if (props.hidden) return;
      const label = textOf(props.children).replace(/\s+/g, ' ').trim();
      out.push({
        value: props.value !== undefined ? String(props.value) : label,
        label: props.label ?? label,
        group,
        disabled: props.disabled,
      });
    }
  });
  return out;
}

/* ───────────────────────────── search ───────────────────────────── */

/** Lower case, accents removed: "Été" → "ete". */
export function normalizeText(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Options matching every word of the query; label-first matches come before the others. */
export function filterOptions(options: SelectOption[], query: string): SelectOption[] {
  const words = normalizeText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return options;
  const scored: { option: SelectOption; rank: number; index: number }[] = [];
  options.forEach((option, index) => {
    const label = normalizeText(option.label);
    const haystack = `${label} ${normalizeText(option.description ?? '')} ${normalizeText(option.keywords ?? '')} ${normalizeText(option.group ?? '')}`;
    if (!words.every((w) => haystack.includes(w))) return;
    const rank = label.startsWith(words[0]) ? 0 : label.split(/[\s\-·,/()]+/).some((t) => t.startsWith(words[0])) ? 1 : 2;
    scored.push({ option, rank, index });
  });
  // Group headings only make sense with options in source order: sort inside each group.
  const grouped = options.some((o) => o.group);
  scored.sort((a, b) =>
    grouped ? a.index - b.index : a.rank - b.rank || a.index - b.index
  );
  return scored.map((s) => s.option);
}

/** The label with the first typed word in bold (only when accents do not shift the offsets). */
function Highlighted({ text, query }: { text: string; query: string }): React.ReactElement {
  const word = normalizeText(query).split(/\s+/).filter(Boolean)[0];
  const flat = normalizeText(text);
  if (!word || flat.length !== text.length) return <>{text}</>;
  const at = flat.indexOf(word);
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <strong className="font-bold underline decoration-brand decoration-2 underline-offset-2">
        {text.slice(at, at + word.length)}
      </strong>
      {text.slice(at + word.length)}
    </>
  );
}

/* ───────────────────────────── component ───────────────────────────── */

interface Section {
  label?: string;
  items: { option: SelectOption; index: number }[];
}

function toSections(options: SelectOption[]): Section[] {
  const sections: Section[] = [];
  options.forEach((option, index) => {
    const last = sections[sections.length - 1];
    if (last && last.label === option.group) last.items.push({ option, index });
    else sections.push({ label: option.group, items: [{ option, index }] });
  });
  return sections;
}

const nextEnabled = (options: SelectOption[], from: number, step: 1 | -1): number => {
  for (let i = from + step; i >= 0 && i < options.length; i += step) if (!options[i].disabled) return i;
  return from;
};

export function Select({
  id,
  name,
  value,
  defaultValue,
  onChange,
  onValueChange,
  options,
  children,
  placeholder = 'Sélectionner…',
  searchPlaceholder = 'Rechercher…',
  searchable,
  disabled,
  required,
  className,
  panelClassName,
  title,
  autoFocus,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  'data-testid': testId,
}: SelectProps): React.ReactElement {
  const autoId = React.useId();
  const triggerId = id ?? autoId;
  const listId = `${triggerId}-list`;

  const all = React.useMemo<SelectOption[]>(
    () => [...(options ?? []), ...optionsFromChildren(children)],
    [options, children]
  );

  const controlled = value !== undefined;
  const [inner, setInner] = React.useState<string | undefined>(
    defaultValue !== undefined ? String(defaultValue) : undefined
  );
  // A native select shows its first option when nothing else is chosen.
  const current = controlled ? String(value) : (inner ?? all[0]?.value ?? '');
  const selected = all.find((o) => o.value === current);

  const [open, setOpen] = React.useState(false);
  const [portalTarget, setPortalTarget] = React.useState<Element | null>(null);
  const [query, setQuery] = React.useState('');
  const [active, setActive] = React.useState(0);
  const [invalid, setInvalid] = React.useState(false);

  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const panelRef = React.useRef<HTMLDivElement | null>(null);
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const listRef = React.useRef<HTMLDivElement | null>(null);
  const hiddenRef = React.useRef<HTMLInputElement | null>(null);

  const showSearch = searchable ?? all.length >= SEARCH_FROM;
  const { refs, floatingStyles, placement } = useFloating({
    open,
    placement: 'bottom-start',
    strategy: 'fixed',
    // top/left instead of a transform: the panel animates its own transform.
    transform: false,
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(4),
      flip({ padding: 8 }),
      shift({ padding: 8 }),
      size({
        padding: 8,
        apply({ rects, availableHeight, elements }) {
          Object.assign(elements.floating.style, {
            minWidth: `${Math.max(rects.reference.width, showSearch ? 224 : 112)}px`,
            maxWidth: 'min(28rem, calc(100vw - 1rem))',
            maxHeight: `${Math.max(160, Math.min(availableHeight, 400))}px`,
          });
        },
      }),
    ],
  });

  const visible = React.useMemo(() => filterOptions(all, query), [all, query]);
  const sections = React.useMemo(() => toSections(visible), [visible]);

  const setTrigger = React.useCallback(
    (el: HTMLButtonElement | null) => {
      triggerRef.current = el;
      refs.setReference(el);
    },
    [refs]
  );
  const setPanel = React.useCallback(
    (el: HTMLDivElement | null) => {
      panelRef.current = el;
      refs.setFloating(el);
    },
    [refs]
  );

  const openPanel = React.useCallback(
    (initialQuery = '') => {
      if (disabled) return;
      const list = filterOptions(all, initialQuery);
      const at = list.findIndex((o) => o.value === current && !o.disabled);
      setQuery(initialQuery);
      setActive(initialQuery ? Math.max(0, list.findIndex((o) => !o.disabled)) : at >= 0 ? at : Math.max(0, list.findIndex((o) => !o.disabled)));
      setPortalTarget(triggerRef.current?.closest('dialog') ?? document.body);
      setOpen(true);
    },
    [all, current, disabled]
  );

  const closePanel = React.useCallback((refocus: boolean) => {
    setOpen(false);
    setQuery('');
    if (refocus) triggerRef.current?.focus();
  }, []);

  const commit = React.useCallback(
    (next: string) => {
      if (!controlled) setInner(next);
      setInvalid(false);
      const target = { id: triggerId, name: name ?? '', value: next };
      onChange?.({ type: 'change', target, currentTarget: target });
      onValueChange?.(next);
      closePanel(true);
    },
    [controlled, triggerId, name, onChange, onValueChange, closePanel]
  );

  // Focus the search field on open; close on a press outside the trigger and the panel.
  React.useEffect(() => {
    if (!open) return;
    inputRef.current?.focus({ preventScroll: true });
    const onPointerDown = (e: PointerEvent): void => {
      const t = e.target as Node;
      if (panelRef.current?.contains(t) || triggerRef.current?.contains(t)) return;
      setOpen(false);
      setQuery('');
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  // Keep the active option in view.
  React.useEffect(() => {
    if (!open) return;
    document.getElementById(`${triggerId}-opt-${active}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [open, active, triggerId, visible]);

  // `form.reset()` brings an uncontrolled select back to its initial value.
  React.useEffect(() => {
    const form = hiddenRef.current?.form;
    if (!form || controlled) return;
    const reset = (): void => {
      setInner(defaultValue !== undefined ? String(defaultValue) : undefined);
      setInvalid(false);
    };
    form.addEventListener('reset', reset);
    return () => form.removeEventListener('reset', reset);
  }, [controlled, defaultValue]);

  React.useEffect(() => {
    if (autoFocus) triggerRef.current?.focus();
  }, [autoFocus]);

  const onTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>): void => {
    if (disabled || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) openPanel();
    } else if (e.key.length === 1 && e.key !== ' ') {
      // Type-ahead: the first letter opens the list already filtered.
      e.preventDefault();
      openPanel(e.key);
    }
  };

  const onPanelKeyDown = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    const last = visible.length - 1;
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setActive((a) => nextEnabled(visible, a, 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setActive((a) => nextEnabled(visible, a, -1));
        break;
      case 'PageDown':
        e.preventDefault();
        setActive((a) => nextEnabled(visible, Math.min(a + 7, last) - 1, 1));
        break;
      case 'PageUp':
        e.preventDefault();
        setActive((a) => nextEnabled(visible, Math.max(a - 7, 0) + 1, -1));
        break;
      case 'Home':
        if (e.target === inputRef.current && query) return; // caret moves in the text
        e.preventDefault();
        setActive(nextEnabled(visible, -1, 1));
        break;
      case 'End':
        if (e.target === inputRef.current && query) return;
        e.preventDefault();
        setActive(nextEnabled(visible, last + 1, -1));
        break;
      case 'Enter': {
        e.preventDefault(); // never submits the form around it
        const option = visible[active];
        if (option && !option.disabled) commit(option.value);
        break;
      }
      case 'Escape':
        // The list closes; a dialog around it stays open.
        e.preventDefault();
        e.stopPropagation();
        closePanel(true);
        break;
      case 'Tab':
        closePanel(false);
        break;
    }
  };

  const onSearch = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const next = e.target.value;
    const list = filterOptions(all, next);
    setQuery(next);
    setActive(Math.max(0, list.findIndex((o) => !o.disabled)));
  };

  const isPlaceholder = !selected || selected.value === '';
  const origin = placement.startsWith('top') ? 'bottom' : 'top';
  const count = visible.length;

  return (
    <>
      <button
        ref={setTrigger}
        id={triggerId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid ?? (invalid ? true : undefined)}
        aria-required={required || undefined}
        data-testid={testId}
        data-value={current}
        data-open={open ? '' : undefined}
        disabled={disabled}
        title={title}
        onClick={() => (open ? closePanel(false) : openPanel())}
        onKeyDown={onTriggerKeyDown}
        className={cn(
          'cursor-pointer',
          className ?? fieldClass,
          // Structure last: a select class set for the native element (block, appearance-none…) must not undo it.
          'group flex items-center justify-between gap-2 text-left disabled:cursor-not-allowed'
        )}
      >
        <span className={cn('min-w-0 flex-1 truncate', isPlaceholder && 'text-ink-3 dark:text-snow-3')}>
          {selected ? selected.label || ' ' : placeholder}
        </span>
        <ChevronDownIcon
          aria-hidden="true"
          className="size-4 shrink-0 text-ink-3 transition-transform duration-150 ease-(--ease-plot) group-data-[open]:rotate-180 dark:text-snow-3"
        />
      </button>

      {name && <input ref={hiddenRef} type="hidden" name={name} value={current} disabled={disabled} />}
      {required && (
        // Gives the browser's form validation something to refuse; the invalid state lands on the trigger.
        <input
          tabIndex={-1}
          aria-hidden="true"
          required
          value={current}
          onChange={() => undefined}
          onInvalid={(e) => {
            e.preventDefault();
            setInvalid(true);
            triggerRef.current?.focus();
          }}
          className="pointer-events-none absolute size-px opacity-0"
        />
      )}

      {open &&
        portalTarget &&
        createPortal(
          <div
            ref={setPanel}
            style={{ ...floatingStyles, transformOrigin: `${origin} left` }}
            data-side={placement.split('-')[0]}
            onKeyDown={onPanelKeyDown}
            className={cn(
              'select-panel z-50 flex flex-col overflow-hidden rounded-md border border-line-strong bg-white text-ink shadow-lg dark:border-night-line-strong dark:bg-night-2 dark:text-snow',
              panelClassName
            )}
          >
            <div
              className={cn(
                'relative shrink-0 border-b border-line focus-within:border-brand dark:border-night-line dark:focus-within:border-brand-soft',
                !showSearch && 'sr-only'
              )}
            >
              <MagnifyingGlassIcon
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3 dark:text-snow-3"
              />
              <input
                ref={inputRef}
                type="text"
                role="combobox"
                aria-expanded="true"
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={visible[active] ? `${triggerId}-opt-${active}` : undefined}
                aria-label={searchPlaceholder}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="done"
                placeholder={searchPlaceholder}
                value={query}
                onChange={onSearch}
                className="h-11 w-full border-0 bg-transparent pl-9 pr-9 text-base text-ink caret-brand shadow-none outline-none! ring-0 focus:border-0 focus:shadow-none focus:ring-0 placeholder:text-ink-3 sm:text-sm dark:text-snow dark:placeholder:text-snow-3"
              />
              {query && (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Effacer la recherche"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setQuery('');
                    setActive(Math.max(0, all.findIndex((o) => !o.disabled)));
                    inputRef.current?.focus();
                  }}
                  className="absolute right-1 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-sm text-ink-3 transition-colors hover:text-ink dark:text-snow-3 dark:hover:text-snow"
                >
                  <XMarkIcon aria-hidden="true" className="size-4" />
                </button>
              )}
            </div>

            <div
              ref={listRef}
              id={listId}
              role="listbox"
              aria-label={ariaLabel ?? searchPlaceholder}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1"
            >
              {count === 0 && (
                <p className="px-3 py-6 text-center text-sm text-ink-3 dark:text-snow-3">
                  {all.length === 0 ? 'Aucun choix disponible.' : <>Aucun résultat pour «&nbsp;{query}&nbsp;».</>}
                </p>
              )}
              {sections.map((section, s) => {
                const rows = section.items.map(({ option, index }) => {
                  const isActive = index === active;
                  const isSelected = option.value === current;
                  return (
                    <div
                      key={`${option.value}:${index}`}
                      id={`${triggerId}-opt-${index}`}
                      role="option"
                      aria-selected={isSelected}
                      aria-disabled={option.disabled || undefined}
                      data-value={option.value}
                      data-active={isActive ? '' : undefined}
                      style={{ '--i': Math.min(index, 8) } as React.CSSProperties}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseMove={() => !option.disabled && !isActive && setActive(index)}
                      onClick={() => !option.disabled && commit(option.value)}
                      className={cn(
                        'select-option flex min-h-10 cursor-pointer items-center gap-2 rounded-sm px-3 py-2 text-sm pointer-coarse:min-h-11',
                        isActive && 'bg-paper-2 dark:bg-night-3',
                        isSelected && 'font-semibold',
                        option.disabled && 'cursor-not-allowed opacity-50'
                      )}
                    >
                      <span className="min-w-0 flex-1 break-words">
                        <Highlighted text={option.label || ' '} query={query} />
                        {option.description && (
                          <span className="mt-0.5 block text-xs font-normal text-ink-3 dark:text-snow-3">
                            {option.description}
                          </span>
                        )}
                      </span>
                      {isSelected && <CheckIcon aria-hidden="true" className="size-4 shrink-0 text-brand-strong dark:text-brand-soft" />}
                    </div>
                  );
                });
                return section.label ? (
                  <div key={`g${s}`} role="group" aria-label={section.label} className="pb-1">
                    <div
                      role="presentation"
                      className="px-3 pb-1 pt-2 font-narrow text-legend font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3"
                    >
                      {section.label}
                    </div>
                    {rows}
                  </div>
                ) : (
                  <React.Fragment key={`g${s}`}>{rows}</React.Fragment>
                );
              })}
            </div>

            <div role="status" aria-live="polite" className="sr-only">
              {count === 0 ? 'Aucun résultat' : `${count} résultat${count > 1 ? 's' : ''}`}
            </div>
          </div>,
          portalTarget
        )}
    </>
  );
}

export default Select;
