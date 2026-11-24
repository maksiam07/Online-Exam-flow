"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { clockOffsetMs } from "@/lib/domain/timing";

/**
 * The browser's estimate of the server clock. The offset starts from the time embedded in the
 * page and is refined on every API response (midpoint of the round trip), so a student who
 * changes their computer clock gains nothing: the deadline is enforced by the server anyway.
 */
export function useServerClock(initialServerNowIso: string) {
  const offset = useRef(0);

  useEffect(() => {
    offset.current = Date.parse(initialServerNowIso) - Date.now();
  }, [initialServerNowIso]);

  const sync = useCallback((sentAt: number, receivedAt: number, serverNowIso: string) => {
    const serverNow = Date.parse(serverNowIso);
    if (Number.isFinite(serverNow)) offset.current = clockOffsetMs(sentAt, receivedAt, serverNow);
  }, []);

  /** Only call from effects and event handlers (never during render). */
  const now = useCallback(() => Date.now() + offset.current, []);
  // Stable identity: effects that depend on the clock must not re-run on every render.
  return useMemo(() => ({ now, sync }), [now, sync]);
}
