/**
 * How full a usage limit is. Pure, and free of other imports, so the dashboard
 * webview can use it too.
 */

/** The usage (percent) from which a limit is a warning, and critical. */
export type UsageThresholds = { warning: number; critical: number };

/** How high the usage is, for coloring. */
export type UsageLevel = "normal" | "warning" | "critical";

/** The level of a percent. */
export const getLevel = (
  pct: number,
  thresholds: UsageThresholds,
): UsageLevel => {
  if (pct >= thresholds.critical) return "critical";
  if (pct >= thresholds.warning) return "warning";
  return "normal";
};
