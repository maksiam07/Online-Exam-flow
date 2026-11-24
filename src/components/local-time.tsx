"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * Renders a timestamp in the *viewer's* timezone and locale. The server render uses UTC,
 * and the client swaps in the local value after hydration (no mismatch warning).
 */
export function LocalTime({
  iso,
  dateStyle = "medium",
  timeStyle,
}: {
  iso: string;
  dateStyle?: Intl.DateTimeFormatOptions["dateStyle"];
  timeStyle?: Intl.DateTimeFormatOptions["timeStyle"];
}) {
  const isClient = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const date = new Date(iso);
  const text = new Intl.DateTimeFormat(isClient ? undefined : "en-GB", {
    dateStyle,
    timeStyle,
    timeZone: isClient ? undefined : "UTC",
  }).format(date);
  return <time dateTime={iso}>{text}</time>;
}
