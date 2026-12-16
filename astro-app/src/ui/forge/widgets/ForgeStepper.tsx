'use client';

import { type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check } from 'lucide-react';
import { forgeEase, springSnappy, useForgeEffects } from '../motion/forgeMotion';
import { ForgeSpecularButton } from '../primitives/ForgeSpecularButton';

export interface ForgeStepDefinition {
  id: string;
  title: string;
  subtitle?: string;
  status?: 'pending' | 'active' | 'done' | 'dropped';
  canProceed?: boolean;
  content?: ReactNode;
}

/**
 * Multi-step wizard & phase navigator inspired by React Bits Stepper.
 * Supports interactive wizard mode (Back / Next / Finish with validation gates)
 * as well as compact phase-rail mode for Hub active plans.
 */
export function ForgeStepper({
  steps,
  activeIndex,
  onStepChange,
  onComplete,
  completeLabel = 'Complete',
  mode = 'wizard',
  className = '',
}: {
  steps: ForgeStepDefinition[];
  activeIndex: number;
  onStepChange: (nextIndex: number) => void;
  onComplete?: () => void;
  completeLabel?: string;
  mode?: 'wizard' | 'phases';
  className?: string;
}) {
  const { reduced } = useForgeEffects();
  const current = steps[activeIndex];
  const isLast = activeIndex === steps.length - 1;
  const canNext = current?.canProceed !== false;

  return (
    <div data-mode={mode} className={`forge-stepper${className ? ` ${className}` : ''}`}>
      <ol className="forge-stepper-rail" aria-label="Progress steps">
        {steps.map((step, idx) => {
          const isDone = step.status === 'done' || (mode === 'wizard' && idx < activeIndex);
          const isActive = idx === activeIndex;
          return (
            <li key={step.id} className="forge-stepper-node-wrap">
              <button
                type="button"
                className="forge-stepper-node"
                data-state={isActive ? 'active' : isDone ? 'done' : 'pending'}
                aria-current={isActive ? 'step' : undefined}
                onClick={() => {
                  if (mode === 'phases' || idx <= activeIndex) onStepChange(idx);
                }}
              >
                <span className="forge-stepper-circle" aria-hidden="true">
                  {isDone ? <Check size={12} strokeWidth={2.6} /> : idx + 1}
                </span>
                <span className="forge-stepper-meta">
                  <strong>{step.title}</strong>
                  {step.subtitle ? <small>{step.subtitle}</small> : null}
                </span>
              </button>
              {idx < steps.length - 1 ? (
                <span className="forge-stepper-connector" aria-hidden="true">
                  <motion.span
                    className="forge-stepper-connector-fill"
                    initial={false}
                    animate={{ scaleX: isDone ? 1 : 0 }}
                    transition={reduced ? { duration: 0 } : springSnappy}
                  />
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>

      {mode === 'wizard' && current?.content ? (
        <div className="forge-stepper-stage">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={current.id}
              initial={reduced ? { opacity: 0 } : { opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, x: -14 }}
              transition={{ duration: reduced ? 0.08 : 0.2, ease: forgeEase }}
            >
              {current.content}
            </motion.div>
          </AnimatePresence>
        </div>
      ) : null}

      {mode === 'wizard' ? (
        <footer className="forge-stepper-foot">
          <ForgeSpecularButton
            variant="secondary"
            size="sm"
            disabled={activeIndex === 0}
            onClick={() => onStepChange(Math.max(0, activeIndex - 1))}
          >
            Back
          </ForgeSpecularButton>
          <span className="forge-stepper-counter">
            Step {activeIndex + 1} of {steps.length}
          </span>
          {isLast ? (
            <ForgeSpecularButton
              variant="primary"
              size="sm"
              disabled={!canNext}
              onClick={onComplete}
            >
              {completeLabel}
            </ForgeSpecularButton>
          ) : (
            <ForgeSpecularButton
              variant="primary"
              size="sm"
              disabled={!canNext}
              onClick={() => onStepChange(Math.min(steps.length - 1, activeIndex + 1))}
            >
              Continue
            </ForgeSpecularButton>
          )}
        </footer>
      ) : null}
    </div>
  );
}
