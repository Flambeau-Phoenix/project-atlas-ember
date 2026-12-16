'use client';

import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { springSnappy, useForgeEffects } from '../motion/forgeMotion';

export interface ForgeSegmentOption<T extends string = string> {
  value: T;
  label: string;
  icon?: ReactNode;
  title?: string;
}

export interface ForgeRubberSegmentProps<T extends string = string> {
  options: ForgeSegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
  role?: 'tablist' | 'radiogroup';
  className?: string;
}

/**
 * Elastic segmented control inspired by React Bits Rubber Segment.
 * Smooth sliding molten indicator with tactile spring settle; preserves DOM stability
 * (never remounts sibling editors or panels).
 */
export function ForgeRubberSegment<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'md',
  role = 'radiogroup',
  className = '',
}: ForgeRubberSegmentProps<T>) {
  const uid = useId();
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const { reduced, effects } = useForgeEffects();

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = -1;
    if (e.key === 'ArrowRight') next = (index + 1) % options.length;
    else if (e.key === 'ArrowLeft') next = (index - 1 + options.length) % options.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = options.length - 1;
    if (next >= 0) {
      e.preventDefault();
      onChange(options[next].value);
      refs.current[next]?.focus();
    }
  }

  return (
    <div
      role={role}
      aria-label={ariaLabel}
      data-size={size}
      className={`forge-segment${className ? ` ${className}` : ''}`}
    >
      {options.map((opt, idx) => {
        const active = opt.value === value;
        const itemRole = role === 'tablist' ? 'tab' : 'radio';
        return (
          <button
            key={opt.value}
            ref={(el) => {
              refs.current[idx] = el;
            }}
            type="button"
            role={itemRole}
            aria-checked={role === 'radiogroup' ? active : undefined}
            aria-selected={role === 'tablist' ? active : undefined}
            tabIndex={active ? 0 : -1}
            title={opt.title ?? opt.label}
            data-active={active ? '' : undefined}
            className="forge-segment-btn"
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => onKeyDown(e, idx)}
          >
            {active ? (
              <motion.span
                layoutId={`segment-${uid}`}
                className="forge-segment-thumb"
                transition={
                  reduced
                    ? { duration: 0 }
                    : effects === 'expressive'
                      ? { type: 'spring', stiffness: 460, damping: 26, mass: 0.7 }
                      : springSnappy
                }
                aria-hidden="true"
              />
            ) : null}
            <span className="forge-segment-inner">
              {opt.icon ? <span className="forge-segment-icon" aria-hidden="true">{opt.icon}</span> : null}
              <span>{opt.label}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
