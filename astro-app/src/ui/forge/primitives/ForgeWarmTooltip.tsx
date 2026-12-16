'use client';

import {
  createContext,
  useCallback,
  useContext,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { forgeEase, useForgeEffects } from '../motion/forgeMotion';

interface TooltipGroupContextValue {
  warm: boolean;
  markOpen: () => void;
  markClose: () => void;
}

const TooltipGroupContext = createContext<TooltipGroupContextValue>({
  warm: false,
  markOpen: () => {},
  markClose: () => {},
});

/**
 * Shared warm-delay provider inspired by React Bits Warm Tooltip.
 * Once a tooltip opens in the group, adjacent tooltips appear immediately while moving across a toolbar or dock.
 */
export function ForgeTooltipProvider({
  children,
  cooldownMs = 360,
}: {
  children: ReactNode;
  cooldownMs?: number;
}) {
  const [warm, setWarm] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const markOpen = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setWarm(true);
  }, []);

  const markClose = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setWarm(false), cooldownMs);
  }, [cooldownMs]);

  return (
    <TooltipGroupContext.Provider value={{ warm, markOpen, markClose }}>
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
  const { warm, markOpen, markClose } = useContext(TooltipGroupContext);
  const { reduced } = useForgeEffects();
  const [open, setOpen] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tooltipId = useId();

  function enter() {
    if (timerRef.current) clearTimeout(timerRef.current);
    const wait = warm ? 20 : delayMs;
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
