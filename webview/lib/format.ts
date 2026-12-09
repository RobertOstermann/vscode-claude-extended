/** Number formatting for the dashboard. */

import type { UsageLevel, UsageThresholds } from "@/status/thresholds";
import { getLevel } from "@/status/thresholds";

export { formatCost } from "@/common/format";

/** The share of a part in a whole, in percent. 0 when the whole is 0. */
export const share = (part: number, whole: number): number =>
  whole > 0 ? (part / whole) * 100 : 0;

/** `1.2M`, `34.5K`, or `812`. */
export const formatCompact = (value: number, locale: string): string =>
  new Intl.NumberFormat(locale, {
    notation: "compact",
    maximumFractionDigits: value >= 1000 ? 1 : 0,
  }).format(value);

export const formatInteger = (value: number, locale: string): string =>
  new Intl.NumberFormat(locale).format(Math.round(value));

/** A date like `Dec 9`, from a local `2026-12-09` key. */
export const formatDay = (dateKey: string, locale: string): string => {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
  }).format(new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1));
};

/** The date and time of a moment, for the last activity of a session. */
export const formatDateTime = (timeMs: number, locale: string): string =>
  new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(timeMs));

const TONES = {
  normal: "success",
  warning: "warning",
  critical: "destructive",
} as const satisfies Record<UsageLevel, string>;

/** Which color a usage percent gets. */
export const usageTone = (
  pct: number,
  thresholds: UsageThresholds,
): (typeof TONES)[UsageLevel] => TONES[getLevel(pct, thresholds)];
