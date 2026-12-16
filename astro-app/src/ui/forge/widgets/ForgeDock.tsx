'use client';

import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, ChevronUp, Compass } from 'lucide-react';
import { springSnappy, useForgeEffects } from '../motion/forgeMotion';
import { ForgeWarmTooltip } from '../primitives/ForgeWarmTooltip';

export interface ForgeDockItem {
  id: string;
  label: string;
  tag?: string;
  icon: ReactNode;
  active?: boolean;
  onSelect: () => void;
}

/**
 * Collapsible tool launcher dock inspired by React Bits Dock.
 * Uses fixed hit-target slot widths so hover lift never shifts adjacent clickable targets.
 * Designed to sit centered at bottom with safe clearance from the bottom-right MUI X launcher.
 */
export function ForgeDock({
  items,
  label = 'Self-Hosted Tools',
  defaultCollapsed = false,
  className = '',
}: {
  items: ForgeDockItem[];
  label?: string;
  defaultCollapsed?: boolean;
  className?: string;
}) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const { reduced, effects } = useForgeEffects();

  return (
    <div
      className={`forge-dock-shell${className ? ` ${className}` : ''}`}
      role="region"
      aria-label={label}
    >
      <AnimatePresence mode="wait" initial={false}>
        {collapsed ? (
          <motion.button
            key="collapsed"
            type="button"
            className="forge-dock-pill-toggle"
            onClick={() => setCollapsed(false)}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
            transition={reduced ? { duration: 0.08 } : springSnappy}
          >
            <Compass size={14} className="forge-text-molten" aria-hidden="true" />
            <span>{label}</span>
            <span className="forge-chip-mini">{items.length}</span>
            <ChevronUp size={13} aria-hidden="true" />
          </motion.button>
        ) : (
          <motion.div
            key="expanded"
            className="forge-dock-bar"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.97 }}
            transition={reduced ? { duration: 0.08 } : springSnappy}
            onMouseLeave={() => setHoveredIdx(null)}
          >
            <div className="forge-dock-items">
              {items.map((item, idx) => {
                const dist = hoveredIdx === null ? 99 : Math.abs(hoveredIdx - idx);
                const lift =
                  reduced || effects === 'off'
                    ? 0
                    : dist === 0
                      ? -5
                      : dist === 1 && effects === 'expressive'
                        ? -2
                        : 0;
                const scale =
                  reduced || effects === 'off'
                    ? 1
                    : dist === 0
                      ? 1.12
                      : dist === 1 && effects === 'expressive'
                        ? 1.04
                        : 1;

                return (
                  <ForgeWarmTooltip
                    key={item.id}
                    label={item.label}
                    shortcut={item.tag}
                    side="top"
                  >
                    <button
                      type="button"
                      aria-label={item.label}
                      data-active={item.active ? '' : undefined}
                      className="forge-dock-slot"
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onFocus={() => setHoveredIdx(idx)}
                      onBlur={() => setHoveredIdx(null)}
                      onClick={item.onSelect}
                    >
                      <motion.span
                        className="forge-dock-icon-tile"
                        animate={{ y: lift, scale }}
                        transition={reduced ? { duration: 0 } : springSnappy}
                      >
                        {item.icon}
                      </motion.span>
                      {item.active ? <span className="forge-dock-active-dot" aria-hidden="true" /> : null}
                    </button>
                  </ForgeWarmTooltip>
                );
              })}
            </div>
            <span className="forge-dock-divider" aria-hidden="true" />
            <ForgeWarmTooltip label="Collapse dock" side="top">
              <button
                type="button"
                aria-label="Collapse tools dock"
                className="forge-dock-collapse-btn"
                onClick={() => setCollapsed(true)}
              >
                <ChevronDown size={14} />
              </button>
            </ForgeWarmTooltip>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
