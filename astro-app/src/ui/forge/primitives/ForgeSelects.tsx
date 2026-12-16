'use client';

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, FolderTree, Search, X } from 'lucide-react';
import { forgeEase, springSnappy, useForgeEffects } from '../motion/forgeMotion';

/* ── Forge Glide Select ────────────────────────────────────────────────── */

export interface ForgeSelectOption {
  value: string;
  label: string;
  description?: string;
  tag?: string;
  icon?: ReactNode;
}

export function ForgeGlideSelect({
  options,
  value,
  onChange,
  placeholder = 'Select…',
  ariaLabel = 'Select option',
  disabled = false,
  className = '',
}: {
  options: ForgeSelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState<number>(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const uid = useId();
  const { reduced } = useForgeEffects();

  const selectedIndex = options.findIndex((o) => o.value === value);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : null;
  const activeIdx = hovered >= 0 ? hovered : selectedIndex;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [open]);

  function onTriggerKey(e: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setHovered(Math.max(0, selectedIndex));
        setOpen(true);
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHovered((i) => (i + 1) % options.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHovered((i) => (i - 1 + options.length) % options.length);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const target = options[Math.max(0, activeIdx)];
      if (target) onChange(target.value);
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      if (e.key === 'Escape') e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    }
  }

  return (
    <div ref={rootRef} className={`forge-select${className ? ` ${className}` : ''}`}>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${uid}-listbox`}
        aria-label={ariaLabel}
        disabled={disabled}
        className="forge-select-trigger"
        onClick={() => {
          if (disabled) return;
          setHovered(selectedIndex);
          setOpen((v) => !v);
        }}
        onKeyDown={onTriggerKey}
      >
        <span className="forge-select-value" data-empty={!selected ? '' : undefined}>
          {selected?.icon ? <span className="forge-select-icon">{selected.icon}</span> : null}
          <span>{selected ? selected.label : placeholder}</span>
        </span>
        <ChevronDown
          size={14}
          className="forge-select-chevron"
          data-open={open ? '' : undefined}
          aria-hidden="true"
        />
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            id={`${uid}-listbox`}
            role="listbox"
            aria-label={ariaLabel}
            className="forge-select-menu"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -3, scale: 0.98 }}
            transition={{ duration: reduced ? 0.08 : 0.16, ease: forgeEase }}
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isActive = idx === activeIdx;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  data-active={isActive ? '' : undefined}
                  className="forge-select-option"
                  onMouseEnter={() => setHovered(idx)}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                    triggerRef.current?.focus();
                  }}
                >
                  {isActive ? (
                    <motion.span
                      layoutId={`glide-${uid}`}
                      className="forge-select-glide-pill"
                      transition={reduced ? { duration: 0 } : springSnappy}
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="forge-select-option-inner">
                    {opt.icon ? <span className="forge-select-icon">{opt.icon}</span> : null}
                    <span className="forge-select-option-copy">
                      <strong>{opt.label}</strong>
                      {opt.description ? <small>{opt.description}</small> : null}
                    </span>
                    {opt.tag ? <span className="forge-chip-mini">{opt.tag}</span> : null}
                    <Check
                      size={14}
                      className="forge-select-check"
                      data-visible={isSelected ? '' : undefined}
                      aria-hidden="true"
                    />
                  </span>
                </button>
              );
            })}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/* ── Searchable Icon-Rich Combobox (e.g. 11 Artifact Kinds) ────────────── */

export function ForgeCombobox({
  options,
  value,
  onChange,
  placeholder = 'Search options…',
  ariaLabel = 'Searchable selector',
  className = '',
}: {
  options: ForgeSelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const uid = useId();
  const { reduced } = useForgeEffects();

  const selected = options.find((o) => o.value === value);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) =>
      `${o.label} ${o.value} ${o.description ?? ''} ${o.tag ?? ''}`.toLowerCase().includes(q),
    );
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [open]);

  function openMenu() {
    setQuery('');
    setCursor(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  return (
    <div ref={rootRef} className={`forge-select forge-combobox${className ? ` ${className}` : ''}`}>
      <button
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${uid}-combo`}
        aria-label={ariaLabel}
        className="forge-select-trigger forge-combobox-trigger"
        onClick={() => (open ? setOpen(false) : openMenu())}
      >
        <span className="forge-select-value">
          {selected?.icon ? <span className="forge-select-icon is-molten">{selected.icon}</span> : null}
          <span className="forge-combobox-selected-text">
            <strong>{selected?.label ?? placeholder}</strong>
            {selected?.description ? <small>{selected.description}</small> : null}
          </span>
        </span>
        <ChevronDown
          size={14}
          className="forge-select-chevron"
          data-open={open ? '' : undefined}
          aria-hidden="true"
        />
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            id={`${uid}-combo`}
            className="forge-select-menu forge-combobox-menu"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -3, scale: 0.98 }}
            transition={{ duration: reduced ? 0.08 : 0.16, ease: forgeEase }}
          >
            <div className="forge-combobox-search">
              <Search size={13} aria-hidden="true" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setCursor(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown' && filtered.length) {
                    e.preventDefault();
                    setCursor((c) => (c + 1) % filtered.length);
                  } else if (e.key === 'ArrowUp' && filtered.length) {
                    e.preventDefault();
                    setCursor((c) => (c - 1 + filtered.length) % filtered.length);
                  } else if (e.key === 'Enter' && filtered.length) {
                    e.preventDefault();
                    onChange(filtered[cursor % filtered.length].value);
                    setOpen(false);
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setOpen(false);
                  }
                }}
                placeholder={placeholder}
                aria-label={placeholder}
              />
            </div>
            <div role="listbox" className="forge-combobox-list">
              {filtered.length ? (
                filtered.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isActive = idx === cursor;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      data-active={isActive ? '' : undefined}
                      className="forge-select-option"
                      onMouseEnter={() => setCursor(idx)}
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                    >
                      <span className="forge-select-option-inner">
                        {opt.icon ? <span className="forge-select-icon">{opt.icon}</span> : null}
                        <span className="forge-select-option-copy">
                          <strong>{opt.label}</strong>
                          {opt.description ? <small>{opt.description}</small> : null}
                        </span>
                        {opt.tag ? <span className="forge-chip-mini">{opt.tag}</span> : null}
                        <Check
                          size={14}
                          className="forge-select-check"
                          data-visible={isSelected ? '' : undefined}
                          aria-hidden="true"
                        />
                      </span>
                    </button>
                  );
                })
              ) : (
                <p className="forge-select-empty">No matching types.</p>
              )}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/* ── Hierarchical Parent Tree Select ───────────────────────────────────── */

export interface ForgeTreeNodeOption {
  id: string;
  title: string;
  parentId: string | null;
  kindLabel: string;
  icon?: ReactNode;
}

export function ForgeTreeSelect({
  nodes,
  value,
  onChange,
  rootLabel = 'Project root',
  ariaLabel = 'Select parent artifact',
  className = '',
}: {
  nodes: ForgeTreeNodeOption[];
  value: string;
  onChange: (parentId: string) => void;
  rootLabel?: string;
  ariaLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const treeUid = useId();
  const { reduced } = useForgeEffects();

  const flattened = useMemo(() => {
    const byParent = new Map<string | null, ForgeTreeNodeOption[]>();
    const byId = new Map(nodes.map((n) => [n.id, n]));
    for (const node of nodes) {
      const p = node.parentId && byId.has(node.parentId) ? node.parentId : null;
      const list = byParent.get(p) ?? [];
      list.push(node);
      byParent.set(p, list);
    }

    const out: Array<ForgeTreeNodeOption & { depth: number; path: string }> = [];
    const visit = (parent: string | null, depth: number, crumbs: string[], seen: Set<string>) => {
      for (const item of byParent.get(parent) ?? []) {
        if (seen.has(item.id)) continue;
        const nextCrumbs = [...crumbs, item.title];
        out.push({ ...item, depth, path: nextCrumbs.join(' / ') });
        const nextSeen = new Set(seen);
        nextSeen.add(item.id);
        visit(item.id, depth + 1, nextCrumbs, nextSeen);
      }
    };
    visit(null, 0, [], new Set());
    return out;
  }, [nodes]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return flattened;
    return flattened.filter((n) => `${n.title} ${n.path} ${n.kindLabel}`.toLowerCase().includes(q));
  }, [flattened, query]);

  const selected = flattened.find((n) => n.id === value);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [open]);

  return (
    <div ref={rootRef} className={`forge-select forge-combobox${className ? ` ${className}` : ''}`}>
      <button
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${treeUid}-tree`}
        aria-label={ariaLabel}
        className="forge-select-trigger forge-combobox-trigger"
        onClick={() => {
          setQuery('');
          setOpen((v) => !v);
          requestAnimationFrame(() => inputRef.current?.focus());
        }}
      >
        <span className="forge-select-value">
          <span className="forge-select-icon">{selected?.icon ?? <FolderTree size={14} />}</span>
          <span className="forge-combobox-selected-text">
            <strong>{selected ? selected.title : rootLabel}</strong>
            <small>{selected ? selected.path : 'Top-level workspace artifact'}</small>
          </span>
        </span>
        <ChevronDown
          size={14}
          className="forge-select-chevron"
          data-open={open ? '' : undefined}
          aria-hidden="true"
        />
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            className="forge-select-menu forge-combobox-menu"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -3, scale: 0.98 }}
            transition={{ duration: reduced ? 0.08 : 0.16, ease: forgeEase }}
          >
            <div className="forge-combobox-search">
              <Search size={13} aria-hidden="true" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    setOpen(false);
                  }
                }}
                placeholder="Filter parent hierarchy…"
                aria-label="Filter parent hierarchy"
              />
            </div>
            <div id={`${treeUid}-tree`} role="listbox" className="forge-combobox-list">
              <button
                type="button"
                role="option"
                aria-selected={value === ''}
                data-active={value === '' ? '' : undefined}
                className="forge-select-option"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
              >
                <span className="forge-select-option-inner">
                  <span className="forge-select-icon"><FolderTree size={14} /></span>
                  <span className="forge-select-option-copy">
                    <strong>{rootLabel}</strong>
                    <small>Top-level project directory</small>
                  </span>
                  <Check size={14} className="forge-select-check" data-visible={value === '' ? '' : undefined} />
                </span>
              </button>

              {filtered.map((node) => {
                const isSelected = node.id === value;
                return (
                  <button
                    key={node.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-active={isSelected ? '' : undefined}
                    className="forge-select-option"
                    style={{ paddingLeft: `${10 + Math.min(node.depth, 4) * 14}px` }}
                    onClick={() => {
                      onChange(node.id);
                      setOpen(false);
                    }}
                  >
                    <span className="forge-select-option-inner">
                      {node.icon ? <span className="forge-select-icon">{node.icon}</span> : null}
                      <span className="forge-select-option-copy">
                        <strong>{node.title}</strong>
                        <small>{node.kindLabel}</small>
                      </span>
                      <Check size={14} className="forge-select-check" data-visible={isSelected ? '' : undefined} />
                    </span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/* ── Editable Label Chip Input ─────────────────────────────────────────── */

export function ForgeChipInput({
  values,
  onChange,
  suggestions = [],
  placeholder = 'Add label and press Enter…',
  ariaLabel = 'Labels',
}: {
  values: string[];
  onChange: (next: string[]) => void;
  suggestions?: string[];
  placeholder?: string;
  ariaLabel?: string;
}) {
  const [draft, setDraft] = useState('');

  function addChip(raw: string) {
    const clean = raw.trim().toLowerCase().replace(/\s+/g, '-');
    if (!clean || values.includes(clean)) {
      setDraft('');
      return;
    }
    onChange([...values, clean]);
    setDraft('');
  }

  function removeChip(chip: string) {
    onChange(values.filter((v) => v !== chip));
  }

  const unusedSuggestions = suggestions.filter((s) => !values.includes(s)).slice(0, 5);

  return (
    <div className="forge-chip-input-wrap">
      <div className="forge-chip-input">
        {values.map((chip) => (
          <span key={chip} className="forge-chip-token">
            <span className="forge-chip-dot" aria-hidden="true" />
            <span>{chip}</span>
            <button
              type="button"
              aria-label={`Remove label ${chip}`}
              className="forge-chip-remove"
              onClick={() => removeChip(chip)}
            >
              <X size={11} />
            </button>
          </span>
        ))}
        <input
          type="text"
          value={draft}
          aria-label={ariaLabel}
          placeholder={values.length ? 'Add more…' : placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              e.stopPropagation();
              addChip(draft);
            } else if (e.key === 'Backspace' && !draft && values.length) {
              removeChip(values[values.length - 1]);
            }
          }}
          onBlur={() => {
            if (draft.trim()) addChip(draft);
          }}
        />
      </div>
      {unusedSuggestions.length > 0 ? (
        <div className="forge-chip-suggestions">
          {unusedSuggestions.map((s) => (
            <button key={s} type="button" className="forge-chip-suggest-btn" onClick={() => addChip(s)}>
              + {s}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
