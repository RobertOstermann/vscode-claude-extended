/** Number formatting for the dashboard. */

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

/** Which color a usage percent gets. */
export const usageTone = (
  pct: number,
  thresholds: { warning: number; critical: number },
): "success" | "warning" | "destructive" =>
  pct >= thresholds.critical
    ? "destructive"
    : pct >= thresholds.warning
      ? "warning"
      : "success";
