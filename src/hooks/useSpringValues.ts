import { useEffect, useRef, useState } from 'react';

export interface SpringConfig {
  stiffness?: number;
  damping?: number;
  precision?: number;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Lightweight damped harmonic-oscillator spring hook for smooth 60fps SVG gauge motion.
 * Automatically idles (zero RAF ticks) once all channels settle within `precision`,
 * and snaps immediately when `prefers-reduced-motion` is enabled.
 */
export function useSpringTuple<T extends readonly number[]>(
  targets: T,
  config: SpringConfig = {}
): number[] {
  const { stiffness = 210, damping = 21, precision = 0.0004 } = config;

  const [values, setValues] = useState<number[]>(() => [...targets]);
  const currentRef = useRef<number[]>([...targets]);
  const velocityRef = useRef<number[]>(targets.map(() => 0));
  const targetsRef = useRef<number[]>([...targets]);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number | null>(null);

  const targetKey = targets.join(',');

  useEffect(() => {
    targetsRef.current = [...targets];

    if (prefersReducedMotion()) {
      currentRef.current = [...targets];
      velocityRef.current = targets.map(() => 0);
      setValues([...targets]);
      return;
    }

    // If an animation loop is already running, it will smoothly chase the updated targetsRef
    if (rafRef.current !== null) return;

    lastTimeRef.current = null;

    const step = (timestamp: number) => {
      if (lastTimeRef.current === null) {
        lastTimeRef.current = timestamp;
      }
      // Clamp timestep to prevent instability when returning from a background tab
      const dt = Math.min(0.032, Math.max(0.001, (timestamp - lastTimeRef.current) / 1000));
      lastTimeRef.current = timestamp;

      const cur = currentRef.current;
      const vel = velocityRef.current;
      const tgt = targetsRef.current;

      let settled = true;
      const nextValues = new Array<number>(tgt.length);

      for (let i = 0; i < tgt.length; i += 1) {
        const displacement = cur[i] - tgt[i];
        const springForce = -stiffness * displacement;
        const dampingForce = -damping * vel[i];
        const acceleration = springForce + dampingForce;

        vel[i] += acceleration * dt;
        cur[i] += vel[i] * dt;

        if (Math.abs(cur[i] - tgt[i]) > precision || Math.abs(vel[i]) > precision) {
          settled = false;
        } else {
          cur[i] = tgt[i];
          vel[i] = 0;
        }
        nextValues[i] = cur[i];
      }

      setValues(nextValues);

      if (settled) {
        rafRef.current = null;
        lastTimeRef.current = null;
      } else {
        rafRef.current = window.requestAnimationFrame(step);
      }
    };

    rafRef.current = window.requestAnimationFrame(step);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetKey, stiffness, damping, precision]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  return values;
}
