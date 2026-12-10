'use client';

import { useEffect, useRef } from 'react';
import type { CreatureTraits } from '@/lib/types';
import { renderPortrait } from '@/lib/renderer';
import { hashString } from '@/lib/simulation';

export default function CreaturePortrait({
  traits,
  seedKey,
  className,
  scale = 1,
  eyeScale = 1,
}: {
  traits: CreatureTraits;
  seedKey: string;
  className?: string;
  scale?: number;
  eyeScale?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const seed = hashString(seedKey);
    const loop = (now: number) => {
      if (ref.current) renderPortrait(ref.current, traits, (now - start) / 1000 * (0.6 + traits.speed * 0.12), seed, scale, eyeScale);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [traits, seedKey, scale, eyeScale]);
  return <canvas ref={ref} className={className} aria-hidden />;
}
