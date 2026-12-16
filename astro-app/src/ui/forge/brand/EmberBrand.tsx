'use client';

import { useId } from 'react';
import { motion } from 'motion/react';
import { forgeEase, useForgeEffects } from '../motion/forgeMotion';

export interface EmberMarkProps {
  size?: number;
  variant?: 'color' | 'mono';
  className?: string;
}

/**
 * Original Ember Forge geometric faceted anvil-ember emblem.
 * Crisp at 16px, 24px, 48px and in monochrome.
 */
export function EmberMark({ size = 32, variant = 'color', className = '' }: EmberMarkProps) {
  const uid = useId().replace(/:/g, '');
  const mono = variant === 'mono';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={`forge-brand-mark${className ? ` ${className}` : ''}`}
    >
      {!mono && (
        <defs>
          <linearGradient id={`${uid}-shell`} x1="12" y1="6" x2="52" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1B1D22" />
            <stop offset="100%" stopColor="#090A0C" />
          </linearGradient>
          <linearGradient id={`${uid}-outer`} x1="32" y1="10" x2="32" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FF965A" />
            <stop offset="52%" stopColor="#FF7029" />
            <stop offset="100%" stopColor="#C84A12" />
          </linearGradient>
          <linearGradient id={`${uid}-core`} x1="32" y1="24" x2="32" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFF0E3" />
            <stop offset="100%" stopColor="#FF965A" />
          </linearGradient>
        </defs>
      )}
      {/* Chamfered obsidian forge housing */}
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="14"
        fill={mono ? 'none' : `url(#${uid}-shell)`}
        stroke={mono ? 'currentColor' : '#35383E'}
        strokeWidth="2"
      />
      {/* Left faceted forge wing */}
      <path
        d="M30 11L15 31L25 51L29 44L22 31L30 20V11Z"
        fill={mono ? 'currentColor' : `url(#${uid}-outer)`}
      />
      {/* Right faceted forge wing with angular negative space */}
      <path
        d="M34 11V20L42 31L35 44L39 51L49 31L34 11Z"
        fill={mono ? 'currentColor' : `url(#${uid}-outer)`}
        opacity={mono ? 0.72 : 0.92}
      />
      {/* Incandescent diamond ember core */}
      <path
        d="M32 23L38.5 33L32 47L25.5 33L32 23Z"
        fill={mono ? 'currentColor' : `url(#${uid}-core)`}
      />
    </svg>
  );
}

export function EmberWordmark({
  size = 32,
  subtitle = 'WORKSPACE',
  badge,
  variant = 'color',
}: {
  size?: number;
  subtitle?: string;
  badge?: string;
  variant?: 'color' | 'mono';
}) {
  return (
    <span className="forge-wordmark">
      <EmberMark size={size} variant={variant} />
      <span className="forge-wordmark-text">
        <span className="forge-wordmark-row">
          <strong className="forge-wordmark-title">Ember</strong>
          {badge ? <span className="forge-wordmark-badge">{badge}</span> : null}
        </span>
        {subtitle ? <small className="forge-wordmark-sub">{subtitle}</small> : null}
      </span>
    </span>
  );
}

/**
 * Controlled one-shot Electric Ember brand reveal (inspired by React Bits Electric Logo).
 * Draws the geometric facets and ignites the molten core once, then settles calmly.
 * Never loops continuously; degrades cleanly to static mark under reduced motion or effects='off'.
 */
export function ElectricEmberReveal({
  size = 56,
  replayKey = 0,
}: {
  size?: number;
  replayKey?: number;
}) {
  const { reduced, effects } = useForgeEffects();
  const uid = useId().replace(/:/g, '');

  if (reduced) {
    return <EmberMark size={size} />;
  }

  const duration = effects === 'expressive' ? 0.75 : 0.5;

  return (
    <motion.svg
      key={replayKey}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="forge-brand-mark forge-brand-reveal"
      initial={{ scale: 0.94, opacity: 0.85 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.4, ease: forgeEase }}
    >
      <defs>
        <linearGradient id={`${uid}-shell`} x1="12" y1="6" x2="52" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1B1D22" />
          <stop offset="100%" stopColor="#090A0C" />
        </linearGradient>
        <linearGradient id={`${uid}-outer`} x1="32" y1="10" x2="32" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF965A" />
          <stop offset="52%" stopColor="#FF7029" />
          <stop offset="100%" stopColor="#C84A12" />
        </linearGradient>
        <linearGradient id={`${uid}-core`} x1="32" y1="24" x2="32" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF0E3" />
          <stop offset="100%" stopColor="#FF965A" />
        </linearGradient>
      </defs>

      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="14"
        fill={`url(#${uid}-shell)`}
        stroke="#35383E"
        strokeWidth="2"
      />

      {/* One-shot molten electric border trace */}
      <motion.rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="14"
        stroke="#FF7029"
        strokeWidth="2"
        initial={{ pathLength: 0, opacity: 0.95 }}
        animate={{ pathLength: 1, opacity: 0 }}
        transition={{ duration: duration + 0.25, ease: forgeEase }}
      />

      {/* Facet stroke draw then fill */}
      <motion.path
        d="M30 11L15 31L25 51L29 44L22 31L30 20V11Z"
        fill={`url(#${uid}-outer)`}
        stroke="#FF965A"
        strokeWidth="1.2"
        initial={{ pathLength: 0, fillOpacity: 0 }}
        animate={{ pathLength: 1, fillOpacity: 1 }}
        transition={{
          pathLength: { duration: duration * 0.7, ease: forgeEase },
          fillOpacity: { duration: 0.25, delay: duration * 0.45 },
        }}
      />
      <motion.path
        d="M34 11V20L42 31L35 44L39 51L49 31L34 11Z"
        fill={`url(#${uid}-outer)`}
        stroke="#FF965A"
        strokeWidth="1.2"
        initial={{ pathLength: 0, fillOpacity: 0 }}
        animate={{ pathLength: 1, fillOpacity: 0.92 }}
        transition={{
          pathLength: { duration: duration * 0.7, delay: 0.08, ease: forgeEase },
          fillOpacity: { duration: 0.25, delay: duration * 0.5 },
        }}
      />

      {/* Incandescent core ignition */}
      <motion.path
        d="M32 23L38.5 33L32 47L25.5 33L32 23Z"
        fill={`url(#${uid}-core)`}
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        style={{ transformOrigin: '32px 35px' }}
        transition={{ duration: 0.34, delay: duration * 0.48, ease: forgeEase }}
      />
    </motion.svg>
  );
}
