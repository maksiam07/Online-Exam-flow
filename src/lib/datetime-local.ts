/**
 * `<input type="datetime-local">` works in the *browser's* timezone without an offset
 * ("2026-12-01T09:30"). These helpers convert between that and real instants, and must run
 * in the browser so the teacher's own timezone is used.
 */
const pad = (n: number) => String(n).padStart(2, "0");

export function toDateTimeLocalValue(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function fromDateTimeLocalValue(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)) return null;
  // ECMAScript parses date-time strings without an offset as local time.
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Local value → ISO string for the server, or "" when empty/invalid (the server rejects it). */
export function localValueToIso(value: string): string {
  return fromDateTimeLocalValue(value)?.toISOString() ?? "";
}

/** A sensible default: the next full hour from `now`, plus `addHours`. */
export function nextFullHour(now: Date, addHours = 0): Date {
  const d = new Date(now);
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1 + addHours);
  return d;
}
