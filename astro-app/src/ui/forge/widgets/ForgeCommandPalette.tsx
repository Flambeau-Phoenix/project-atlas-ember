'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CornerDownLeft, Search, X } from 'lucide-react';
import { forgeEase, springSpatial, useForgeEffects } from '../motion/forgeMotion';

export interface ForgeCommandItem {
  id: string;
  group: string;
  title: string;
  subtitle?: string;
  badge?: string;
  shortcut?: string;
  icon?: ReactNode;
  onSelect: () => void;
}

/**
 * Raycast/Linear-grade Ctrl+K Command Palette for Ember Forge.
 * Supports grouped results, keyboard navigation, instant fuzzy filter,
 * preview footer, Escape close, and focus restoration.
 */
export function ForgeCommandPalette({
  open,
  onClose,
  items,
  placeholder = 'Search artifacts, architecture nodes, commands, or tools…',
}: {
  open: boolean;
  onClose: () => void;
  items: ForgeCommandItem[];
  placeholder?: string;
}) {
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const { reduced } = useForgeEffects();

  const filtered = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!tokens.length) return items;
    return items.filter((item) => {
      const hay = `${item.title} ${item.subtitle ?? ''} ${item.group} ${item.badge ?? ''}`.toLowerCase();
      return tokens.every((t) => hay.includes(t));
    });
  }, [items, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, ForgeCommandItem[]>();
    for (const item of filtered) {
      const list = map.get(item.group) ?? [];
      list.push(item);
      map.set(item.group, list);
    }
    return [...map.entries()];
  }, [filtered]);

  useEffect(() => {
    if (!open) return;
    prevFocusRef.current = document.activeElement as HTMLElement | null;
    requestAnimationFrame(() => inputRef.current?.focus());
    return () => {
      prevFocusRef.current?.focus?.();
    };
  }, [open]);

  function handleClose() {
    setQuery('');
    setCursor(0);
    onClose();
  }

  const safeCursor = filtered.length ? cursor % filtered.length : 0;
  const activeItem = filtered[safeCursor];

  return (
    <AnimatePresence>
      {open ? (
        <div data-ember-forge-portal="" className="forge-modal-portal">
          <motion.div
            className="forge-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0.08 : 0.16, ease: forgeEase }}
            onClick={handleClose}
            aria-hidden="true"
          />
          <div className="forge-palette-viewport" onClick={handleClose}>
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Command palette"
              className="forge-palette-card"
              initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -8 }}
              transition={reduced ? { duration: 0.08 } : springSpatial}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="forge-palette-search">
                <Search size={16} className="forge-text-molten" aria-hidden="true" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setCursor(0);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      handleClose();
                    } else if (e.key === 'ArrowDown' && filtered.length) {
                      e.preventDefault();
                      setCursor((c) => (c + 1) % filtered.length);
                    } else if (e.key === 'ArrowUp' && filtered.length) {
                      e.preventDefault();
                      setCursor((c) => (c - 1 + filtered.length) % filtered.length);
                    } else if (e.key === 'Enter' && activeItem) {
                      e.preventDefault();
                      activeItem.onSelect();
                      handleClose();
                    }
                  }}
                  placeholder={placeholder}
                  aria-label="Command palette search"
                />
                {query ? (
                  <button
                    type="button"
                    aria-label="Clear search"
                    className="forge-palette-clear"
                    onClick={() => {
                      setQuery('');
                      setCursor(0);
                      inputRef.current?.focus();
                    }}
                  >
                    <X size={14} />
                  </button>
                ) : (
                  <kbd className="forge-kbd">ESC</kbd>
                )}
              </div>

              <div className="forge-palette-body" role="listbox">
                {grouped.length ? (
                  grouped.map(([groupName, groupItems]) => (
                    <div key={groupName} className="forge-palette-group">
                      <div className="forge-palette-group-title">{groupName}</div>
                      {groupItems.map((item) => {
                        const globalIdx = filtered.indexOf(item);
                        const active = globalIdx === safeCursor;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="option"
                            aria-selected={active}
                            data-active={active ? '' : undefined}
                            className="forge-palette-row"
                            onMouseEnter={() => setCursor(globalIdx)}
                            onClick={() => {
                              item.onSelect();
                              handleClose();
                            }}
                          >
                            {item.icon ? <span className="forge-palette-row-icon">{item.icon}</span> : null}
                            <span className="forge-palette-row-copy">
                              <strong>{item.title}</strong>
                              {item.subtitle ? <small>{item.subtitle}</small> : null}
                            </span>
                            {item.badge ? <span className="forge-chip-mini">{item.badge}</span> : null}
                            {item.shortcut ? <kbd className="forge-kbd">{item.shortcut}</kbd> : null}
                          </button>
                        );
                      })}
                    </div>
                  ))
                ) : (
                  <div className="forge-palette-empty">
                    No matching artifacts, nodes, commands, or tools for &ldquo;{query}&rdquo;.
                  </div>
                )}
              </div>

              <footer className="forge-palette-foot">
                <span className="forge-palette-hint">
                  <kbd className="forge-kbd">↑↓</kbd> navigate
                  <kbd className="forge-kbd"><CornerDownLeft size={10} /></kbd> open
                  <kbd className="forge-kbd">ESC</kbd> close
                </span>
                {activeItem ? (
                  <span className="forge-palette-preview-tag">
                    {activeItem.group} · {activeItem.title}
                  </span>
                ) : null}
              </footer>
            </motion.div>
          </div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
