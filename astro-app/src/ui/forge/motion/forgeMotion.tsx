'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { MotionConfig, motion, useReducedMotion } from 'motion/react';

export type ForgeEffectsMode = 'off' | 'subtle' | 'expressive';

const STORAGE_KEY = 'ember-forge-effects';

export const forgeEase = [0.2, 0.75, 0.25, 1] as const;

export const forgeDurations = {
  fast: 0.12,
  normal: 0.19,
  expand: 0.28,
  major: 0.36,
} as const;

export const springSnappy = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 34,
  mass: 0.7,
};

export const springSpatial = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 32,
  mass: 0.85,
};

export const springGentle = {
  type: 'spring' as const,
  stiffness: 280,
  damping: 28,
  mass: 0.9,
};

interface ForgeEffectsContextValue {
  effects: ForgeEffectsMode;
  setEffects: (mode: ForgeEffectsMode) => void;
  reduced: boolean;
}

const ForgeEffectsContext = createContext<ForgeEffectsContextValue>({
  effects: 'subtle',
  setEffects: () => {},
  reduced: false,
});

export function ForgeProvider({
  children,
  defaultEffects = 'subtle',
}: {
  children: ReactNode;
  defaultEffects?: ForgeEffectsMode;
}) {
  const [effects, setEffectsState] = useState<ForgeEffectsMode>(defaultEffects);
  const systemReduced = useReducedMotion();

  useEffect(() => {
    let active = true;
    const syncFromStorage = () => {
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (active && (saved === 'off' || saved === 'subtle' || saved === 'expressive')) {
          setEffectsState(saved);
        }
      } catch {
        // Ignore storage access errors in restricted contexts
      }
    };
    const id = window.requestAnimationFrame(syncFromStorage);
    window.addEventListener('storage', syncFromStorage);
    return () => {
      active = false;
      window.cancelAnimationFrame(id);
      window.removeEventListener('storage', syncFromStorage);
    };
  }, []);

  const setEffects = useCallback((mode: ForgeEffectsMode) => {
    setEffectsState(mode);
    try {
      window.localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const reduced = Boolean(systemReduced) || effects === 'off';

  const value = useMemo(
    () => ({ effects, setEffects, reduced }),
    [effects, setEffects, reduced],
  );

  return (
    <ForgeEffectsContext.Provider value={value}>
      <MotionConfig reducedMotion={effects === 'off' ? 'always' : 'user'}>
        {children}
      </MotionConfig>
    </ForgeEffectsContext.Provider>
  );
}

export function useForgeEffects() {
  return useContext(ForgeEffectsContext);
}

export function ForgeAnimatedContent({
  children,
  delay = 0,
  distance = 12,
  className = '',
}: {
  children: ReactNode;
  delay?: number;
  distance?: number;
  className?: string;
}) {
  const { reduced, effects } = useForgeEffects();

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0.92, y: effects === 'expressive' ? Math.min(10, distance) : 5 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: forgeDurations.normal,
        delay,
        ease: forgeEase,
      }}
    >
      {children}
    </motion.div>
  );
}
