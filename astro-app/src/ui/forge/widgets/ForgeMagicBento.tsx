'use client';

import {
  useRef,
  type HTMLAttributes,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { useForgeEffects } from '../motion/forgeMotion';

/**
 * Adaptive responsive Bento grid (natural row heights — zero dead viewport stretching).
 */
export function ForgeMagicBento({
  children,
  columns = 'auto',
  className = '',
}: {
  children: ReactNode;
  columns?: 'auto' | 'bento' | 'list';
  className?: string;
}) {
  return (
    <div data-columns={columns} className={`forge-bento${className ? ` ${className}` : ''}`}>
      {children}
    </div>
  );
}

export interface ForgeMagicCardProps extends HTMLAttributes<HTMLElement> {
  featured?: boolean;
  interactive?: boolean;
  children: ReactNode;
}

/**
 * Spotlight card inspired by React Bits Magic Bento and Magic UI Magic Card.
 * Tracks pointer for subtle molten rim illumination and inner ambient warmth;
 * automatically disables spotlight effects when effects === 'off' or reduced motion is active.
 */
export function ForgeMagicCard({
  featured = false,
  interactive = true,
  children,
  className = '',
  onPointerMove,
  ...rest
}: ForgeMagicCardProps) {
  const ref = useRef<HTMLElement>(null);
  const { reduced, effects } = useForgeEffects();

  function handlePointerMove(e: ReactPointerEvent<HTMLElement>) {
    if (!reduced && interactive && ref.current) {
      const rect = ref.current.getBoundingClientRect();
      ref.current.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
      ref.current.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
    }
    onPointerMove?.(e);
  }

  return (
    <article
      ref={ref}
      onPointerMove={handlePointerMove}
      data-featured={featured ? '' : undefined}
      data-spotlight={!reduced && interactive ? effects : 'off'}
      className={`forge-magic-card${className ? ` ${className}` : ''}`}
      {...rest}
    >
      <span className="forge-magic-card-glow" aria-hidden="true" />
      <div className="forge-magic-card-body">{children}</div>
    </article>
  );
}
