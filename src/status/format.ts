/** Pure formatting helpers. These do not import `vscode`. */

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** Parses an ISO time to epoch milliseconds, or undefined if it is not valid. */
export const parseTime = (
  value: string | null | undefined,
): number | undefined => {
  if (!value) return undefined;
  const time = Date.parse(value);
  return Number.isNaN(time) ? undefined : time;
};

/**
 * A short duration: `3d 12h`, `4h 44m`, `12m`, or `<1m`. Shows the two largest
 * units, as cswap does.
 */
export const formatDuration = (milliseconds: number): string => {
  const ms = Math.max(0, milliseconds);
  if (ms < MINUTE_MS) return "<1m";
  const days = Math.floor(ms / DAY_MS);
  const hours = Math.floor((ms % DAY_MS) / HOUR_MS);
  const minutes = Math.floor((ms % HOUR_MS) / MINUTE_MS);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
};

/** A percent without decimals, for example `6%`. */
export const formatPercent = (pct: number): string => `${Math.round(pct)}%`;

const isSameDay = (a: Date, b: Date): boolean =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

/**
 * A point in time for people: just the time when it is today (`14:10`), and the
 * date as well when it is not (`Dec 12, 22:00`).
 */
export const formatClock = (
  timeMs: number,
  nowMs: number,
  locale?: string,
): string => {
  const time = new Date(timeMs);
  if (isSameDay(time, new Date(nowMs))) {
    return new Intl.DateTimeFormat(locale, { timeStyle: "short" }).format(time);
  }
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(time);
};

/** `$12.34`, or `<$0.01` for a small amount. */
export const formatCost = (usd: number, locale: string): string => {
  if (usd > 0 && usd < 0.01) return `<${formatCost(0.01, locale)}`;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: usd >= 1000 ? 0 : 2,
    maximumFractionDigits: usd >= 1000 ? 0 : 2,
  }).format(usd);
};
