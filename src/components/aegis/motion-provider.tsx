'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

type MotionContextValue = {
  reducedMotion: boolean;
};

const MotionContext = createContext<MotionContextValue>({ reducedMotion: false });

/**
 * Detects prefers-reduced-motion at the provider level so all spring
 * animations can be downgraded to instant/fade transitions.
 *
 * Per Section 6.1 of the master spec: "Always respect prefers-reduced-motion:
 * swap springs for instant/fade transitions, no exceptions."
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  const reducedMotion = usePrefersReducedMotion();
  return <MotionContext.Provider value={{ reducedMotion }}>{children}</MotionContext.Provider>;
}

export function useMotionPrefs() {
  return useContext(MotionContext);
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  return reduced;
}
