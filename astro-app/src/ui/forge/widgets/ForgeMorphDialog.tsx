'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { forgeEase, springSpatial, useForgeEffects } from '../motion/forgeMotion';
import { ForgeIconButton } from '../primitives/ForgeSpecularButton';

/**
 * Spatial Morphing Dialog inspired by Motion Primitives Morphing Dialog.
 * Smoothly expands from a shared layoutId or crisp scale-fade into a focused modal,
 * with Escape close, backdrop click close, and focus restoration.
 */
export function ForgeMorphDialog({
  open,
  onClose,
  title,
  kicker,
  layoutId,
  wide = false,
  headerActions,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  kicker?: string;
  layoutId?: string;
  wide?: boolean;
  headerActions?: ReactNode;
  children: ReactNode;
}) {
  const { reduced } = useForgeEffects();
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    prevFocusRef.current = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    const raf = requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (panel && !panel.contains(document.activeElement)) {
        panel.focus({ preventScroll: true });
      }
    });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey);
      prevFocusRef.current?.focus?.({ preventScroll: true });
    };
  }, [open]);

  return (
    <AnimatePresence>
      {open ? (
        <div data-ember-forge-portal="" className="forge-modal-portal">
          <motion.div
            className="forge-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0.08 : 0.18, ease: forgeEase }}
            onClick={onClose}
            aria-hidden="true"
          />
          <div className="forge-modal-viewport" onClick={onClose}>
            <motion.div
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-label={title}
              tabIndex={-1}
              layoutId={reduced ? undefined : layoutId}
              data-wide={wide ? '' : undefined}
              className="forge-modal-card"
              initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
              transition={reduced ? { duration: 0.08 } : springSpatial}
              onClick={(e) => e.stopPropagation()}
            >
              <header className="forge-modal-head">
                <div className="forge-modal-titles">
                  {kicker ? <span className="forge-kicker">{kicker}</span> : null}
                  <h2>{title}</h2>
                </div>
                <div className="forge-modal-head-right">
                  {headerActions}
                  <ForgeIconButton label="Close dialog" onClick={onClose}>
                    <X size={16} />
                  </ForgeIconButton>
                </div>
              </header>
              <div className="forge-modal-body">{children}</div>
            </motion.div>
          </div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
