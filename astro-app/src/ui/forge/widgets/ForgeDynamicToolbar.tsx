'use client';

import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft } from 'lucide-react';
import { forgeEase, springGentle, useForgeEffects } from '../motion/forgeMotion';
import { ForgeIconButton } from '../primitives/ForgeSpecularButton';
import { ForgeWarmTooltip } from '../primitives/ForgeWarmTooltip';

export interface ForgeToolbarAction {
  id: string;
  label: string;
  shortcut?: string;
  icon: ReactNode;
  onClick?: () => void;
  panel?: (close: () => void) => ReactNode;
}

/**
 * Morphing contextual toolbar inspired by Motion Primitives Toolbar Dynamic.
 * Smoothly expands in-place when an action exposes an inline contextual panel
 * (e.g. artifact [[link]] picker, insert snippet, or reading width controls).
 */
export function ForgeDynamicToolbar({
  actions,
  ariaLabel = 'Contextual toolbar',
  className = '',
}: {
  actions: ForgeToolbarAction[];
  ariaLabel?: string;
  className?: string;
}) {
  const [activePanelId, setActivePanelId] = useState<string | null>(null);
  const { reduced } = useForgeEffects();

  const activeAction = actions.find((a) => a.id === activePanelId && a.panel);

  return (
    <motion.div
      layout={!reduced}
      transition={reduced ? { duration: 0 } : springGentle}
      role="toolbar"
      aria-label={ariaLabel}
      className={`forge-dynamic-toolbar${className ? ` ${className}` : ''}`}
    >
      <AnimatePresence mode="wait" initial={false}>
        {activeAction && activeAction.panel ? (
          <motion.div
            key={`panel-${activeAction.id}`}
            className="forge-dynamic-toolbar-panel"
            initial={reduced ? { opacity: 0 } : { opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, x: -8 }}
            transition={{ duration: reduced ? 0.08 : 0.16, ease: forgeEase }}
          >
            <ForgeIconButton
              label="Back to toolbar"
              size="sm"
              onClick={() => setActivePanelId(null)}
            >
              <ArrowLeft size={14} />
            </ForgeIconButton>
            <span className="forge-dynamic-toolbar-divider" aria-hidden="true" />
            <div className="forge-dynamic-toolbar-slot">
              {activeAction.panel(() => setActivePanelId(null))}
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="strip"
            className="forge-dynamic-toolbar-strip"
            initial={reduced ? { opacity: 0 } : { opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, x: 6 }}
            transition={{ duration: reduced ? 0.08 : 0.15, ease: forgeEase }}
          >
            {actions.map((action) => (
              <ForgeWarmTooltip
                key={action.id}
                label={action.label}
                shortcut={action.shortcut}
                side="top"
              >
                <button
                  type="button"
                  aria-label={action.label}
                  className="forge-toolbar-btn"
                  onClick={() => {
                    if (action.panel) setActivePanelId(action.id);
                    else action.onClick?.();
                  }}
                >
                  {action.icon}
                  <span className="forge-toolbar-btn-label">{action.label}</span>
                </button>
              </ForgeWarmTooltip>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
