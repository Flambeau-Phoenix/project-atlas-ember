'use client';

import { type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { forgeEase, springGentle, useForgeEffects } from '../motion/forgeMotion';

export interface ForgeAnimatedListItem {
  id: string;
  content: ReactNode;
}

/**
 * Spring enter/exit list inspired by React Bits & Magic UI Animated List.
 * Animates only on real item insertions/removals; never loops mock feeds.
 */
export function ForgeAnimatedList({
  items,
  empty,
  className = '',
}: {
  items: ForgeAnimatedListItem[];
  empty?: ReactNode;
  className?: string;
}) {
  const { reduced } = useForgeEffects();

  if (!items.length && empty) {
    return <div className={className}>{empty}</div>;
  }

  return (
    <div className={`forge-animated-list${className ? ` ${className}` : ''}`}>
      <AnimatePresence initial={false}>
        {items.map((item) => (
          <motion.div
            key={item.id}
            layout={!reduced}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.97 }}
            transition={
              reduced
                ? { duration: 0.08 }
                : { opacity: { duration: 0.16, ease: forgeEase }, layout: springGentle }
            }
          >
            {item.content}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
