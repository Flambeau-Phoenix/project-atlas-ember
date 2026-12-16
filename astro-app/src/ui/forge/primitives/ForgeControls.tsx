'use client';

import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { motion } from 'motion/react';
import { springSnappy, useForgeEffects } from '../motion/forgeMotion';

/* ── Spring Check ──────────────────────────────────────────────────────── */

export function ForgeSpringCheck({
  checked,
  indeterminate = false,
  onChange,
  label,
  description,
  disabled = false,
  className = '',
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: (next: boolean) => void;
  label?: ReactNode;
  description?: string;
  disabled?: boolean;
  className?: string;
}) {
  const { reduced } = useForgeEffects();
  const active = checked || indeterminate;

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={indeterminate ? 'mixed' : checked}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      data-checked={active ? '' : undefined}
      className={`forge-check${className ? ` ${className}` : ''}`}
    >
      <motion.span
        className="forge-check-box"
        animate={reduced ? undefined : { scale: active ? [0.9, 1.06, 1] : 1 }}
        transition={springSnappy}
        aria-hidden="true"
      >
        <svg viewBox="0 0 14 14" width="12" height="12" fill="none">
          {indeterminate ? (
            <motion.path
              d="M3 7H11"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: reduced ? 0 : 0.16 }}
            />
          ) : checked ? (
            <motion.path
              d="M2.8 7.2L5.8 10.2L11.4 3.8"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: reduced ? 0 : 0.18 }}
            />
          ) : null}
        </svg>
      </motion.span>
      {label ? (
        <span className="forge-check-copy">
          <span className="forge-check-label">{label}</span>
          {description ? <small className="forge-check-desc">{description}</small> : null}
        </span>
      ) : null}
    </button>
  );
}

/* ── Squish Switch ─────────────────────────────────────────────────────── */

export function ForgeSquishSwitch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  className = '',
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: ReactNode;
  description?: string;
  disabled?: boolean;
  className?: string;
}) {
  const [pressing, setPressing] = useState(false);
  const { reduced } = useForgeEffects();

  return (
    <div className={`forge-switch-row${className ? ` ${className}` : ''}`}>
      {label ? (
        <div className="forge-switch-copy">
          <span className="forge-switch-label">{label}</span>
          {description ? <small className="forge-switch-desc">{description}</small> : null}
        </div>
      ) : null}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={typeof label === 'string' ? label : 'Toggle option'}
        disabled={disabled}
        data-checked={checked ? '' : undefined}
        className="forge-switch-track"
        onClick={() => !disabled && onChange(!checked)}
        onPointerDown={() => !disabled && setPressing(true)}
        onPointerUp={() => setPressing(false)}
        onPointerLeave={() => setPressing(false)}
      >
        <motion.span
          className="forge-switch-thumb"
          animate={{
            x: checked ? 18 : 0,
            width: !reduced && pressing ? 20 : 16,
          }}
          transition={reduced ? { duration: 0 } : springSnappy}
        />
      </button>
    </div>
  );
}

/* ── Jelly Radio ───────────────────────────────────────────────────────── */

export interface ForgeRadioOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  badge?: string;
}

export function ForgeJellyRadio<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel,
  layout = 'cards',
  className = '',
}: {
  options: ForgeRadioOption<T>[];
  value: T;
  onChange: (val: T) => void;
  ariaLabel: string;
  layout?: 'cards' | 'inline';
  className?: string;
}) {
  const uid = useId();
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const { reduced } = useForgeEffects();

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (index + 1) % options.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (index - 1 + options.length) % options.length;
    if (next >= 0) {
      e.preventDefault();
      onChange(options[next].value);
      refs.current[next]?.focus();
    }
  }

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      data-layout={layout}
      className={`forge-radio-group${className ? ` ${className}` : ''}`}
    >
      {options.map((opt, idx) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              refs.current[idx] = el;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            data-active={active ? '' : undefined}
            className="forge-radio-item"
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => onKeyDown(e, idx)}
          >
            <span className="forge-radio-ring" aria-hidden="true">
              {active ? (
                <motion.span
                  layoutId={`jelly-${uid}`}
                  className="forge-radio-dot"
                  initial={reduced ? false : { scale: 0.4 }}
                  animate={{ scale: 1 }}
                  transition={
                    reduced
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 520, damping: 22, mass: 0.65 }
                  }
                />
              ) : null}
            </span>
            <span className="forge-radio-copy">
              <span className="forge-radio-head">
                <strong>{opt.label}</strong>
                {opt.badge ? <span className="forge-chip-mini">{opt.badge}</span> : null}
              </span>
              {opt.description ? <small>{opt.description}</small> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ── Scrub Field ───────────────────────────────────────────────────────── */

export function ForgeScrubField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit = '',
  className = '',
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value));
  const [scrubbing, setScrubbing] = useState(false);
  const dragRef = useRef<{ startX: number; startVal: number; moved: boolean } | null>(null);

  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n / step) * step));
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (editing || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startX: e.clientX, startVal: value, moved: false };
    setScrubbing(true);
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    if (Math.abs(dx) > 3) drag.moved = true;
    if (!drag.moved) return;
    const multiplier = e.shiftKey ? 0.25 : 1;
    const delta = Math.round((dx / 4) * multiplier) * step;
    onChange(clamp(drag.startVal + delta));
  }

  function onPointerUp(e: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    dragRef.current = null;
    setScrubbing(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (drag && !drag.moved) {
      setDraft(String(value));
      setEditing(true);
    }
  }

  function commitDraft() {
    const parsed = Number(draft);
    if (!Number.isNaN(parsed)) onChange(clamp(parsed));
    setEditing(false);
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (editing) return;
    const mult = e.shiftKey ? 5 : 1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onChange(clamp(value + step * mult));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onChange(clamp(value - step * mult));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(min);
    } else if (e.key === 'End') {
      e.preventDefault();
      onChange(max);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      setDraft(String(value));
      setEditing(true);
    }
  }

  return (
    <div
      role="spinbutton"
      tabIndex={editing ? -1 : 0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={`${value}${unit}`}
      data-scrubbing={scrubbing ? '' : undefined}
      className={`forge-scrub${className ? ` ${className}` : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
      title="Drag horizontally to scrub, or click to type"
    >
      <span className="forge-scrub-fill" style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} aria-hidden="true" />
      <span className="forge-scrub-label">{label}</span>
      {editing ? (
        <input
          className="forge-scrub-input"
          type="number"
          min={min}
          max={max}
          step={step}
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitDraft}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitDraft();
            if (e.key === 'Escape') setEditing(false);
          }}
        />
      ) : (
        <span className="forge-scrub-value">
          {value}
          {unit}
        </span>
      )}
    </div>
  );
}
