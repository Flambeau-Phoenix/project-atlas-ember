'use client';

import { useEffect, useRef } from 'react';
import { useForgeEffects } from '../motion/forgeMotion';

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/**
 * Bounded Bayer-dithered molten ember texture inspired by Magic UI Dither.
 * Strictly bounded to the compact hero banner; renders a calm static frame in
 * 'subtle' or reduced motion, gentle drift in 'expressive', hidden in 'off',
 * and pauses automatically when offscreen via IntersectionObserver.
 */
export function ForgeDitherBackdrop({ className = '' }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { reduced, effects } = useForgeEffects();

  useEffect(() => {
    if (effects === 'off') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 160;
    const H = 64;
    canvas.width = W;
    canvas.height = H;

    let visible = true;
    let rafId = 0;
    let phase = 0;
    const animated = !reduced && effects === 'expressive';

    const drawFrame = (t: number) => {
      const img = ctx.createImageData(W, H);
      const data = img.data;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const nx = x / W;
          const ny = y / H;
          // Molten warmth concentrated toward the right-upper forge corner
          const dx = nx - 0.84;
          const dy = ny - 0.32;
          const dist = Math.sqrt(dx * dx * 1.4 + dy * dy * 2.1);
          const wave = Math.sin(nx * 5.5 + t * 0.45) * 0.05 + Math.cos(ny * 4.2 - t * 0.35) * 0.04;
          const intensity = Math.max(0, Math.min(1, 0.82 - dist * 1.05 + wave));
          const threshold = (BAYER_4X4[y & 3][x & 3] + 0.5) / 16;
          const idx = (y * W + x) * 4;
          if (intensity > threshold && intensity > 0.12) {
            const hot = intensity > 0.52;
            data[idx] = hot ? 255 : 200;
            data[idx + 1] = hot ? 112 : 84;
            data[idx + 2] = hot ? 41 : 34;
            data[idx + 3] = Math.round(Math.min(120, intensity * 140));
          } else {
            data[idx + 3] = 0;
          }
        }
      }
      ctx.putImageData(img, 0, 0);
    };

    drawFrame(0);

    if (!animated) return;

    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 },
    );
    io.observe(canvas);

    let last = performance.now();
    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      if (!visible || document.visibilityState !== 'visible') return;
      // Throttle to ~18fps for ultra-low CPU/GPU footprint
      if (now - last < 55) return;
      last = now;
      phase += 0.06;
      drawFrame(phase);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
    };
  }, [reduced, effects]);

  if (effects === 'off') return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`forge-dither-canvas${className ? ` ${className}` : ''}`}
    />
  );
}
