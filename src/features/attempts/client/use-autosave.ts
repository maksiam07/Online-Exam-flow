"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { StoredResponse } from "@/lib/exams/responses";
import type { StudentQuestion } from "@/lib/exams/student-view";

export type LocalAnswer = { response: StoredResponse | null; flagged: boolean; revision: number };
export type SaveStatus = "saved" | "saving" | "offline" | "error";

type BatchItem = {
  answerId: string;
  revision: number;
  response: StoredResponse | null;
  flagged: boolean;
  timeSpentMs: number;
};

const DEBOUNCE_MS = 800;
const HEARTBEAT_MS = 30_000;
const MAX_RETRY_MS = 30_000;

function readStorage(key: string): Record<string, LocalAnswer> {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Record<string, LocalAnswer>) : {};
  } catch {
    return {};
  }
}

/** Server answers, overridden by newer unsynced answers kept on this device. */
function initialAnswers(
  storageKey: string,
  questions: StudentQuestion[],
): Record<string, LocalAnswer> {
  const stored = readStorage(storageKey);
  return Object.fromEntries(
    questions.map((q) => {
      const local = stored[q.answerId];
      const server: LocalAnswer = {
        response: q.response,
        flagged: q.flagged,
        revision: q.revision,
      };
      return [q.answerId, local && local.revision > q.revision ? local : server];
    }),
  );
}

/**
 * Keeps answers safe:
 *  - every change gets a higher revision and is written to localStorage immediately;
 *  - changes are sent in debounced batches; failures retry with exponential backoff;
 *  - leaving the page sends whatever is unsaved with navigator.sendBeacon;
 *  - after a reload, unsynced local answers newer than the server's are restored and resent.
 */
export function useAutosave(opts: {
  attemptId: string;
  questions: StudentQuestion[];
  getTimeSpent: (answerId: string) => number;
  onServerTime: (sentAt: number, receivedAt: number, serverNowIso: string) => void;
  onClosed: () => void;
}) {
  const { attemptId, questions, getTimeSpent, onServerTime, onClosed } = opts;
  const storageKey = `examflow.attempt.${attemptId}`;
  const endpoint = `/api/attempts/${attemptId}/answers`;

  const [initial] = useState(() => initialAnswers(storageKey, questions));
  const [answers, setAnswers] = useState(initial);
  const [status, setStatus] = useState<SaveStatus>("saved");

  const latest = useRef(initial);
  // Server-acknowledged revision and reported time, per answer.
  const acked = useRef<Record<string, number>>(
    Object.fromEntries(questions.map((q) => [q.answerId, q.revision])),
  );
  const reportedTime = useRef<Record<string, number>>(
    Object.fromEntries(questions.map((q) => [q.answerId, q.timeSpentMs])),
  );

  const inFlight = useRef(false);
  const flushAgain = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const retryDelay = useRef(2000);
  const closed = useRef(false);
  // Paused while the attempt is being submitted (answers were flushed just before).
  const paused = useRef(false);
  // Holds the latest flush so timers and listeners never call a stale closure.
  const flushRef = useRef<() => Promise<boolean>>(async () => true);

  const dirtyIds = useCallback(
    () =>
      Object.entries(latest.current)
        .filter(([id, a]) => a.revision > (acked.current[id] ?? 0))
        .map(([id]) => id),
    [],
  );

  const persist = useCallback(() => {
    try {
      const unsynced = Object.fromEntries(dirtyIds().map((id) => [id, latest.current[id]]));
      if (Object.keys(unsynced).length === 0) window.localStorage.removeItem(storageKey);
      else window.localStorage.setItem(storageKey, JSON.stringify(unsynced));
    } catch {
      // Private mode or storage full: autosave to the server still works.
    }
  }, [dirtyIds, storageKey]);

  const schedule = useCallback((delay: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flushRef.current(), delay);
  }, []);

  const buildBatch = useCallback((): BatchItem[] => {
    const items: BatchItem[] = [];
    for (const [id, a] of Object.entries(latest.current)) {
      const timeSpentMs = getTimeSpent(id);
      const dirty = a.revision > (acked.current[id] ?? 0);
      const timeChanged = timeSpentMs > (reportedTime.current[id] ?? 0) + 1000;
      if (dirty || timeChanged) {
        // A time-only update reuses the acknowledged revision, so the server keeps the answer.
        items.push({
          answerId: id,
          revision: dirty ? a.revision : (acked.current[id] ?? 0),
          response: a.response,
          flagged: a.flagged,
          timeSpentMs,
        });
      }
    }
    return items;
  }, [getTimeSpent]);

  const flush = useCallback(async (): Promise<boolean> => {
    if (closed.current || paused.current) return false;
    if (inFlight.current) {
      flushAgain.current = true;
      return false;
    }
    const batch = buildBatch();
    if (batch.length === 0) return true;
    inFlight.current = true;
    const sentAt = Date.now();
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: batch }),
      });
      const receivedAt = Date.now();
      if (res.status === 409) {
        closed.current = true;
        onClosed();
        return false;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as {
        serverNow: string;
        saved: Array<{ answerId: string; revision: number }>;
        rejected: Array<{ answerId: string; error: string }>;
      };
      onServerTime(sentAt, receivedAt, json.serverNow);
      for (const s of json.saved)
        acked.current[s.answerId] = Math.max(acked.current[s.answerId] ?? 0, s.revision);
      for (const r of json.rejected) {
        // Drop rejected changes instead of retrying them forever.
        acked.current[r.answerId] = latest.current[r.answerId]?.revision ?? 0;
      }
      for (const item of batch) {
        reportedTime.current[item.answerId] = Math.max(
          reportedTime.current[item.answerId] ?? 0,
          item.timeSpentMs,
        );
      }
      persist();
      retryDelay.current = 2000;
      const clean = dirtyIds().length === 0;
      setStatus(clean ? "saved" : "saving");
      return clean;
    } catch {
      setStatus(navigator.onLine ? "error" : "offline");
      schedule(retryDelay.current);
      retryDelay.current = Math.min(retryDelay.current * 2, MAX_RETRY_MS);
      return false;
    } finally {
      inFlight.current = false;
      if (flushAgain.current) {
        flushAgain.current = false;
        schedule(200);
      }
    }
  }, [buildBatch, dirtyIds, endpoint, onClosed, onServerTime, persist, schedule]);

  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  const setAnswer = useCallback(
    (answerId: string, patch: Partial<Pick<LocalAnswer, "response" | "flagged">>) => {
      const current = latest.current[answerId];
      if (!current || closed.current) return;
      const next: LocalAnswer = {
        ...current,
        ...patch,
        revision: Math.max(current.revision, acked.current[answerId] ?? 0) + 1,
      };
      latest.current = { ...latest.current, [answerId]: next };
      setAnswers(latest.current);
      persist();
      setStatus("saving");
      schedule(DEBOUNCE_MS);
    },
    [persist, schedule],
  );

  /** Sends what is unsaved even while the page is being closed. */
  const beacon = useCallback(() => {
    const batch = buildBatch();
    if (batch.length === 0 || closed.current || paused.current) return;
    navigator.sendBeacon(
      endpoint,
      new Blob([JSON.stringify({ answers: batch })], { type: "application/json" }),
    );
  }, [buildBatch, endpoint]);

  /** Used before submitting: keep flushing until everything is acknowledged (or time runs out). */
  const flushAll = useCallback(
    async (timeoutMs: number) => {
      const until = Date.now() + timeoutMs;
      while (Date.now() < until) {
        if (await flushRef.current()) return true;
        if (closed.current) return false;
        await new Promise((r) => setTimeout(r, 500));
      }
      return dirtyIds().length === 0;
    },
    [dirtyIds],
  );

  /** Stop sending while a submission is in flight; resume if it fails. */
  const pause = useCallback(() => {
    paused.current = true;
    window.clearTimeout(timer.current);
  }, []);
  const resume = useCallback(() => {
    paused.current = false;
    if (dirtyIds().length > 0) schedule(0);
  }, [dirtyIds, schedule]);

  const clearLocal = useCallback(() => {
    closed.current = true;
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      /* ignore */
    }
  }, [storageKey]);

  useEffect(() => {
    // Anything restored from this device that the server has not seen yet goes out now.
    if (dirtyIds().length > 0) schedule(0);
    const heartbeat = window.setInterval(() => void flushRef.current(), HEARTBEAT_MS);
    const onOnline = () => void flushRef.current();
    const onOffline = () => setStatus("offline");
    const onHidden = () => {
      if (document.visibilityState === "hidden") beacon();
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("pagehide", beacon);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.clearInterval(heartbeat);
      window.clearTimeout(timer.current);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("pagehide", beacon);
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, [beacon, dirtyIds, schedule]);

  return { answers, status, setAnswer, flushAll, pause, resume, clearLocal };
}
