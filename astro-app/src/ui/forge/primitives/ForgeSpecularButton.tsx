'use client';

import {
  useRef,
  type ButtonHTMLAttributes,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { motion } from 'motion/react';
import { Check, Loader2 } from 'lucide-react';
import { springSnappy, useForgeEffects } from '../motion/forgeMotion';

export type ForgeButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ForgeButtonSize = 'sm' | 'md' | 'lg';

export interface ForgeSpecularButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onDrag' | 'onDragStart' | 'onDragEnd' | 'onAnimationStart'> {
  variant?: ForgeButtonVariant;
  size?: ForgeButtonSize;
  loading?: boolean;
  success?: boolean;
  icon?: ReactNode;
  trailingIcon?: ReactNode;
}

/**
 * Tactile primary/secondary/ghost/danger button inspired by React Bits Specular Button.
 * Tracks pointer position for a subtle molten specular sheen on primary/secondary buttons,
 * with crisp spring press physics and loading/success state morphing.
 */
export function ForgeSpecularButton({
  variant = 'primary',
  size = 'md',
  loading = false,
  success = false,
  icon,
  trailingIcon,
  children,
  disabled,
  className = '',
  onPointerMove,
  type = 'button',
  ...rest
}: ForgeSpecularButtonProps) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const { reduced } = useForgeEffects();
  const isDisabled = Boolean(disabled || loading);

  function handlePointerMove(e: ReactPointerEvent<HTMLButtonElement>) {
    if (!reduced && btnRef.current && (variant === 'primary' || variant === 'secondary')) {
      const rect = btnRef.current.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      btnRef.current.style.setProperty('--specular-x', `${x.toFixed(1)}%`);
      btnRef.current.style.setProperty('--specular-y', `${y.toFixed(1)}%`);
    }
    onPointerMove?.(e);
  }

  return (
    <motion.button
      ref={btnRef}
      type={type}
      disabled={isDisabled}
      onPointerMove={handlePointerMove}
      whileTap={reduced || isDisabled ? undefined : { scale: 0.975 }}
      transition={springSnappy}
      data-variant={variant}
      data-size={size}
      data-loading={loading ? '' : undefined}
      data-success={success ? '' : undefined}
      className={`forge-btn${className ? ` ${className}` : ''}`}
      {...rest}
    >
      <span className="forge-btn-sheen" aria-hidden="true" />
      <span className="forge-btn-content">
        {loading ? (
          <Loader2 size={size === 'sm' ? 13 : 15} className="forge-spin" aria-hidden="true" />
        ) : success ? (
          <Check size={size === 'sm' ? 13 : 15} aria-hidden="true" />
        ) : icon ? (
          <span className="forge-btn-icon" aria-hidden="true">{icon}</span>
        ) : null}
        {children}
        {trailingIcon && !loading && !success ? (
          <span className="forge-btn-icon" aria-hidden="true">{trailingIcon}</span>
        ) : null}
      </span>
    </motion.button>
  );
}

export interface ForgeIconButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onDrag' | 'onDragStart' | 'onDragEnd' | 'onAnimationStart'> {
  label: string;
  active?: boolean;
  size?: 'sm' | 'md';
}

export function ForgeIconButton({
  label,
  active = false,
  size = 'md',
  className = '',
  children,
  type = 'button',
  ...rest
}: ForgeIconButtonProps) {
  const { reduced } = useForgeEffects();

  return (
    <motion.button
      type={type}
      aria-label={label}
      title={rest.title ?? label}
      aria-pressed={active ? true : undefined}
      whileTap={reduced || rest.disabled ? undefined : { scale: 0.93 }}
      transition={springSnappy}
      data-active={active ? '' : undefined}
      data-size={size}
      className={`forge-icon-btn${className ? ` ${className}` : ''}`}
      {...rest}
    >
      {children}
    </motion.button>
  );
}
