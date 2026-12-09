/** Pure time helpers. These do not import `vscode`. */

export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;
export const WEEK_MS = 7 * DAY_MS;

/** Parses an ISO time to epoch milliseconds, or undefined if it is not valid. */
export const parseTime = (
  value: string | null | undefined,
): number | undefined => {
  if (!value) return undefined;
  const time = Date.parse(value);
  return Number.isNaN(time) ? undefined : time;
};

/** Local midnight at the start of the day of a time. */
export const startOfDay = (timeMs: number): Date => {
  const date = new Date(timeMs);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
};
