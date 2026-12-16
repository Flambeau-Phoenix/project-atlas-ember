'use client';

import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { springSnappy, useForgeEffects } from '../motion/forgeMotion';

export interface ForgePillNavItem<T extends string = string> {
  id: T;
  label: string;
  icon?: ReactNode;
  badge?: string | number;
}

export interface ForgePillNavProps<T extends string = string> {
  items: ForgePillNavItem<T>[];
  value: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
  compact?: boolean;
  className?: string;
}

/**
 * Animated pill navigation inspired by React Bits Pill Nav.
 * Uses Motion layoutId for a smooth sliding molten pill with zero text shift
 * and full Left/Right/Home/End keyboard navigation.
 */
export function ForgePillNav<T extends string = string>({
  items,
  value,
  onChange,
  ariaLabel = 'Primary navigation',
  compact = false,
  className = '',
}: ForgePillNavProps<T>) {
  const groupId = useId();
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const { reduced } = useForgeEffects();

  function handleKeyDown(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = -1;
    if (e.key === 'ArrowRight') next = (index + 1) % items.length;
    else if (e.key === 'ArrowLeft') next = (index - 1 + items.length) % items.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = items.length - 1;
    if (next >= 0) {
      e.preventDefault();
      onChange(items[next].id);
      btnRefs.current[next]?.focus();
    }
  }

  return (
    <nav
      aria-label={ariaLabel}
      data-compact={compact ? '' : undefined}
      className={`forge-pill-nav${className ? ` ${className}` : ''}`}
    >
      {items.map((item, idx) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            ref={(el) => {
              btnRefs.current[idx] = el;
            }}
            type="button"
            aria-current={active ? 'page' : undefined}
            data-active={active ? '' : undefined}
            className="forge-pill-nav-item"
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
          >
            {active ? (
              <motion.span
                layoutId={`pill-nav-${groupId}`}
                className="forge-pill-nav-indicator"
                transition={reduced ? { duration: 0 } : springSnappy}
                aria-hidden="true"
              />
            ) : null}
            <span className="forge-pill-nav-inner">
              {item.icon ? <span className="forge-pill-nav-icon" aria-hidden="true">{item.icon}</span> : null}
              <span className="forge-pill-nav-label">{item.label}</span>
              {item.badge !== undefined ? (
                <span className="forge-pill-nav-badge">{item.badge}</span>
              ) : null}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
