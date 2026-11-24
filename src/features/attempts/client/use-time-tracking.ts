"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * Measures time spent on each question: the clock only runs for the question on screen and
 * only while the tab is visible. Values are cumulative (the server keeps the maximum it has
 * seen, capped by real elapsed time), so retries and duplicates are harmless.
 */
export function useTimeTracking(currentAnswerId: string, initial: Record<string, number>) {
  const spent = useRef<Record<string, number>>({ ...initial });
  const current = useRef(currentAnswerId);
  const since = useRef<number | null>(null);

  const commit = useCallback(() => {
    if (since.current !== null) {
      const id = current.current;
      spent.current[id] = (spent.current[id] ?? 0) + (performance.now() - since.current);
      since.current = performance.now();
    }
  }, []);

  useEffect(() => {
    commit();
    current.current = currentAnswerId;
    since.current = document.visibilityState === "visible" ? performance.now() : null;
  }, [currentAnswerId, commit]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        commit();
        since.current = null;
      } else {
        since.current = performance.now();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [commit]);

  return useCallback((answerId: string) => {
    const running =
      answerId === current.current && since.current !== null
        ? performance.now() - since.current
        : 0;
    return Math.round((spent.current[answerId] ?? 0) + running);
  }, []);
}
