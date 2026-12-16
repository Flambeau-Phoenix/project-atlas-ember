'use client';

import { useId } from 'react';
import { motion } from 'motion/react';
import { Brain, FolderGit2, Layers, Terminal } from 'lucide-react';
import { useForgeEffects } from '../motion/forgeMotion';

/**
 * Conceptual Context Bridge relationship visual inspired by Magic UI Animated Beam.
 * Clearly labeled as a conceptual flow diagram (not live telemetry).
 * Pauses pulse animations when effects === 'off' or reduced motion is enabled.
 */
export function ForgeAnimatedBeam({
  activeScope = 'Entire project',
  className = '',
}: {
  activeScope?: string;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const { reduced, effects } = useForgeEffects();
  const animatePulse = !reduced && effects !== 'off';

  return (
    <div className={`forge-beam-card${className ? ` ${className}` : ''}`}>
      <div className="forge-beam-head">
        <span className="forge-kicker">CONCEPTUAL ARCHITECTURE · NOT LIVE TELEMETRY</span>
        <span className="forge-chip-mini">Scope: {activeScope}</span>
      </div>

      <div className="forge-beam-stage">
        <svg
          className="forge-beam-svg"
          viewBox="0 0 640 132"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`${uid}-beam`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FF7029" stopOpacity="0" />
              <stop offset="50%" stopColor="#FF965A" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#FF7029" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Base conceptual tracks */}
          <path d="M 105 66 C 175 66, 200 66, 270 66" stroke="#25282D" strokeWidth="2" fill="none" />
          <path d="M 370 66 C 430 66, 445 36, 515 36" stroke="#25282D" strokeWidth="2" fill="none" />
          <path d="M 370 66 C 430 66, 445 96, 515 96" stroke="#25282D" strokeWidth="2" fill="none" />

          {/* Molten animated pulses */}
          {animatePulse ? (
            <>
              <motion.path
                d="M 105 66 C 175 66, 200 66, 270 66"
                stroke={`url(#${uid}-beam)`}
                strokeWidth="2.5"
                strokeDasharray="44 160"
                fill="none"
                initial={{ strokeDashoffset: 204 }}
                animate={{ strokeDashoffset: 0 }}
                transition={{ duration: effects === 'expressive' ? 2.1 : 3.2, repeat: Infinity, ease: 'linear' }}
              />
              <motion.path
                d="M 370 66 C 430 66, 445 36, 515 36"
                stroke={`url(#${uid}-beam)`}
                strokeWidth="2.5"
                strokeDasharray="44 180"
                fill="none"
                initial={{ strokeDashoffset: 224 }}
                animate={{ strokeDashoffset: 0 }}
                transition={{ duration: effects === 'expressive' ? 2.4 : 3.5, delay: 0.4, repeat: Infinity, ease: 'linear' }}
              />
              <motion.path
                d="M 370 66 C 430 66, 445 96, 515 96"
                stroke={`url(#${uid}-beam)`}
                strokeWidth="2"
                strokeDasharray="36 180"
                fill="none"
                initial={{ strokeDashoffset: 216 }}
                animate={{ strokeDashoffset: 0 }}
                transition={{ duration: effects === 'expressive' ? 2.8 : 4.0, delay: 0.9, repeat: Infinity, ease: 'linear' }}
              />
            </>
          ) : (
            <>
              <path d="M 105 66 C 175 66, 200 66, 270 66" stroke="#FF7029" strokeOpacity="0.45" strokeWidth="2" fill="none" />
              <path d="M 370 66 C 430 66, 445 36, 515 36" stroke="#FF7029" strokeOpacity="0.45" strokeWidth="2" fill="none" />
              <path d="M 370 66 C 430 66, 445 96, 515 96" stroke="#C88055" strokeOpacity="0.4" strokeWidth="1.75" strokeDasharray="4 4" fill="none" />
            </>
          )}
        </svg>

        <div className="forge-beam-nodes">
          <div className="forge-beam-node">
            <span className="forge-beam-icon"><FolderGit2 size={15} /></span>
            <span>
              <strong>Local Repo</strong>
              <small>Git &amp; Artifacts</small>
            </span>
          </div>

          <div className="forge-beam-node is-core">
            <span className="forge-beam-icon is-molten"><Layers size={16} /></span>
            <span>
              <strong>Ember Bridge</strong>
              <small>Scoped Markdown</small>
            </span>
          </div>

          <div className="forge-beam-targets">
            <div className="forge-beam-node">
              <span className="forge-beam-icon"><Terminal size={14} /></span>
              <span>
                <strong>Coding Agent</strong>
                <small>CLI / Loopback HTTP</small>
              </span>
            </div>
            <div className="forge-beam-node is-optional">
              <span className="forge-beam-icon"><Brain size={14} /></span>
              <span>
                <strong>Hindsight</strong>
                <small>Optional memory</small>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
