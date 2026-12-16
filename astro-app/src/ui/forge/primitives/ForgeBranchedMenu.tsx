'use client';

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronRight } from 'lucide-react';
import { forgeEase, useForgeEffects } from '../motion/forgeMotion';

export interface ForgeMenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  onSelect?: () => void;
  children?: ForgeMenuItem[];
}

/**
 * Nested context/action menu inspired by React Bits Branched Menu.
 * Supports keyboard navigation, animated branch submenus, Escape close, and focus restoration.
 */
export function ForgeBranchedMenu({
  trigger,
  items,
  align = 'right',
  ariaLabel = 'Actions menu',
}: {
  trigger: ReactNode;
  items: ForgeMenuItem[];
  align?: 'left' | 'right';
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [branchId, setBranchId] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const { reduced } = useForgeEffects();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
        setBranchId(null);
      }
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setBranchId(null);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  function onItemKey(e: KeyboardEvent<HTMLButtonElement>, item: ForgeMenuItem) {
    if (e.key === 'ArrowRight' && item.children?.length) {
      e.preventDefault();
      setBranchId(item.id);
    } else if (e.key === 'ArrowLeft' && branchId) {
      e.preventDefault();
      setBranchId(null);
    }
  }

  return (
    <div ref={rootRef} className="forge-branched-root">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={ariaLabel}
        className="forge-branched-trigger"
        onClick={() => {
          setOpen((v) => !v);
          setBranchId(null);
        }}
      >
        {trigger}
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            role="menu"
            aria-label={ariaLabel}
            data-align={align}
            className="forge-branched-menu"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -3, scale: 0.97 }}
            transition={{ duration: reduced ? 0.08 : 0.15, ease: forgeEase }}
          >
            {items.map((item) => {
              const hasBranch = Boolean(item.children?.length);
              const branchOpen = hasBranch && branchId === item.id;
              return (
                <div
                  key={item.id}
                  className="forge-branched-item-wrap"
                  onMouseEnter={() => setBranchId(hasBranch ? item.id : null)}
                >
                  <button
                    type="button"
                    role="menuitem"
                    aria-haspopup={hasBranch ? 'menu' : undefined}
                    aria-expanded={hasBranch ? branchOpen : undefined}
                    disabled={item.disabled}
                    data-danger={item.danger ? '' : undefined}
                    data-active={branchOpen ? '' : undefined}
                    className="forge-branched-item"
                    onKeyDown={(e) => onItemKey(e, item)}
                    onClick={() => {
                      if (hasBranch) {
                        setBranchId(branchOpen ? null : item.id);
                        return;
                      }
                      item.onSelect?.();
                      setOpen(false);
                      setBranchId(null);
                    }}
                  >
                    {item.icon ? <span className="forge-branched-icon" aria-hidden="true">{item.icon}</span> : null}
                    <span className="forge-branched-label">{item.label}</span>
                    {item.shortcut ? <kbd className="forge-kbd">{item.shortcut}</kbd> : null}
                    {hasBranch ? <ChevronRight size={13} className="forge-branched-arrow" aria-hidden="true" /> : null}
                  </button>

                  <AnimatePresence>
                    {branchOpen && item.children ? (
                      <motion.div
                        role="menu"
                        data-align={align}
                        className="forge-branched-submenu"
                        initial={reduced ? { opacity: 0 } : { opacity: 0, x: align === 'right' ? 6 : -6, scale: 0.97 }}
                        animate={{ opacity: 1, x: 0, scale: 1 }}
                        exit={reduced ? { opacity: 0 } : { opacity: 0, x: align === 'right' ? 4 : -4, scale: 0.98 }}
                        transition={{ duration: reduced ? 0.08 : 0.14, ease: forgeEase }}
                      >
                        {item.children.map((sub) => (
                          <button
                            key={sub.id}
                            type="button"
                            role="menuitem"
                            disabled={sub.disabled}
                            data-danger={sub.danger ? '' : undefined}
                            className="forge-branched-item"
                            onClick={() => {
                              sub.onSelect?.();
                              setOpen(false);
                              setBranchId(null);
                            }}
                          >
                            {sub.icon ? <span className="forge-branched-icon" aria-hidden="true">{sub.icon}</span> : null}
                            <span className="forge-branched-label">{sub.label}</span>
                            {sub.shortcut ? <kbd className="forge-kbd">{sub.shortcut}</kbd> : null}
                          </button>
                        ))}
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </div>
              );
            })}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
