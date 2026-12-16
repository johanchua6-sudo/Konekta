'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface ActiveBox {
  left: number;
  right: number;
  center: number;
}

/**
 * Measures the active child of a row so a highlight can glide to it.
 * Returns null until measured, so the highlight never slides in from the edge on load.
 */
export function useActiveBox<T extends HTMLElement>(selector: string, activeKey: string) {
  const ref = useRef<T>(null);
  const [box, setBox] = useState<ActiveBox | null>(null);

  useIsomorphicLayoutEffect(() => {
    const row = ref.current;
    if (!row) return;
    const measure = () => {
      const item = row.querySelector<HTMLElement>(selector);
      if (!item) {
        setBox(null);
        return;
      }
      const left = item.offsetLeft;
      setBox({ left, right: row.offsetWidth - left - item.offsetWidth, center: left + item.offsetWidth / 2 });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    for (const child of Array.from(row.children)) observer.observe(child);
    return () => observer.disconnect();
  }, [selector, activeKey]);

  return { ref, box };
}

/** Tweens a figure to its new value. */
export function useTween(target: number, duration = 500) {
  const [value, setValue] = useState(target);
  const current = useRef(target);

  useEffect(() => {
    const from = current.current;
    if (from === target) return;
    if (prefersReducedMotion()) {
      current.current = target;
      setValue(target);
      return;
    }
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const progress = Math.min(Math.max((now - start) / duration, 0), 1);
      current.current = progress === 1 ? target : from + (target - from) * (1 - (1 - progress) ** 4);
      setValue(current.current);
      if (progress < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [duration, target]);

  return value;
}

/** Runs a state update inside a view transition, so named elements travel to their new place. */
export function withViewTransition(update: () => void) {
  if (!document.startViewTransition || prefersReducedMotion()) {
    update();
    return;
  }
  document.startViewTransition(() => flushSync(update));
}
