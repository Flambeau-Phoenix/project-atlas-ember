'use client';

import {
  createContext,
  useCallback,
  useContext,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { forgeEase, useForgeEffects } from '../motion/forgeMotion';

interface TooltipGroupContextValue {
  isWarm: () => boolean;
  markOpen: () => void;
  markClose: () => void;
}

const TooltipGroupContext = createContext<TooltipGroupContextValue>({
  isWarm: () => false,
  markOpen: () => {},
  markClose: () => {},
});

/**
 * Shared warm-delay provider inspired by React Bits Warm Tooltip.
 * Once a tooltip opens in the group, adjacent tooltips appear immediately while moving across a toolbar or dock.
 * Uses a ref so hovering tooltips never triggers whole-app re-renders.
 */
export function ForgeTooltipProvider({
  children,
  cooldownMs = 360,
}: {
  children: ReactNode;
  cooldownMs?: number;
}) {
  const warmRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isWarm = useCallback(() => warmRef.current, []);

  const markOpen = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    warmRef.current = true;
  }, []);

  const markClose = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      warmRef.current = false;
    }, cooldownMs);
  }, [cooldownMs]);

  const value = useMemo(() => ({ isWarm, markOpen, markClose }), [isWarm, markOpen, markClose]);

  return (
    <TooltipGroupContext.Provider value={value}>
      {children}
    </TooltipGroupContext.Provider>
  );
}

export function ForgeWarmTooltip({
  label,
  shortcut,
  side = 'top',
  children,
  delayMs = 240,
}: {
  label: string;
  shortcut?: string;
  side?: 'top' | 'bottom';
  children: ReactNode;
  delayMs?: number;
}) {
  const { isWarm, markOpen, markClose } = useContext(TooltipGroupContext);
  const { reduced } = useForgeEffects();
  const [open, setOpen] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tooltipId = useId();

  function enter() {
    if (timerRef.current) clearTimeout(timerRef.current);
    const wait = isWarm() ? 20 : delayMs;
    timerRef.current = setTimeout(() => {
      setOpen(true);
      markOpen();
    }, wait);
  }

  function leave() {
    if (timerRef.current) clearTimeout(timerRef.current);
    setOpen(false);
    markClose();
  }

  return (
    <span
      className="forge-tooltip-anchor"
      onMouseEnter={enter}
      onMouseLeave={leave}
      onFocus={enter}
      onBlur={leave}
      aria-describedby={open ? tooltipId : undefined}
    >
      {children}
      <AnimatePresence>
        {open ? (
          <motion.span
            id={tooltipId}
            role="tooltip"
            data-side={side}
            className="forge-tooltip-bubble"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: side === 'top' ? 4 : -4, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: side === 'top' ? 2 : -2, scale: 0.97 }}
            transition={{ duration: reduced ? 0.08 : 0.14, ease: forgeEase }}
          >
            <span>{label}</span>
            {shortcut ? <kbd className="forge-kbd">{shortcut}</kbd> : null}
          </motion.span>
        ) : null}
      </AnimatePresence>
    </span>
  );
}
