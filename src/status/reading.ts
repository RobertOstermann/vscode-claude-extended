import { formatPercent } from "@/common/format";
import { MINUTE_MS, parseTime } from "@/common/time";
import { getActiveAccount } from "@/cswap/accounts";
import type {
  CswapAccount,
  CswapList,
  CswapUsage,
  CswapWindow,
} from "@/cswap/types";
import type { UsageLevel, UsageThresholds } from "@/status/thresholds";
import { getLevel } from "@/status/thresholds";

/**
 * Turns an account from cswap into what can be shown. Pure, so the rules for
 * stale and unknown numbers live in one place.
 *
 * - Live usage is used when there is some. After a failure (for example a 429)
 *   cswap keeps the last good reading, and that is used instead.
 * - A number whose window has already reset, or that is older than the stale
 *   limit, is not shown. We do not know it any more.
 */

/**
 * Data older than this gets a stale marker (cswap refreshes about every 5
 * minutes).
 */
export const STALE_MARKER_MS = 10 * MINUTE_MS;

/** Why a number is not shown. */
export type UnknownReason = "missing" | "reset" | "too-old";

/** One usage window, ready to show. */
export type WindowReading = {
  /** The percent used, or undefined when it is unknown. */
  pct: number | undefined;
  /** When the window resets, in epoch milliseconds. */
  resetsAtMs: number | undefined;
  unknownReason: UnknownReason | undefined;
  /** Pace details, for the weekly window. */
  aheadOfPace: boolean | undefined;
  willLastToReset: boolean | undefined;
  /** Where the usage would be if it were spread evenly over the window. */
  expectedPct: number | undefined;
  /** When the limit would run out at the current pace, in epoch milliseconds. */
  projectedExhaustionAtMs: number | undefined;
};

/** The usage of one account, ready to show. */
export type UsageReading = {
  source: "live" | "last-good" | "none";
  /** When the numbers were read, in epoch milliseconds. */
  fetchedAtMs: number | undefined;
  /** Whether to mark the numbers as stale. */
  stale: boolean;
  fiveHour: WindowReading;
  sevenDay: WindowReading;
  /** Limits that apply to one model only, for example Opus. */
  scoped: { name: string; window: WindowReading }[];
};

/** What `readAccount` needs to know about the moment and the settings. */
export type ReadContext = {
  nowMs: number;
  /** When we got the list from cswap. */
  polledAtMs: number | undefined;
  /** Numbers older than this are not shown. */
  staleAfterMs: number;
};

/**
 * When cswap read the live or the last good usage of an account: its time, or
 * else its age at `polledAtMs`. Undefined when cswap says neither.
 */
export const readFetchedAt = (
  account: CswapAccount,
  source: "live" | "last-good",
  polledAtMs: number | undefined,
): number | undefined => {
  const fetchedAt = parseTime(
    source === "live" ? account.usageFetchedAt : account.lastGoodFetchedAt,
  );
  if (fetchedAt !== undefined) return fetchedAt;
  const ageSeconds =
    source === "live" ? account.usageAgeSeconds : account.lastGoodAgeSeconds;
  if (
    polledAtMs !== undefined &&
    ageSeconds !== null &&
    ageSeconds !== undefined
  ) {
    return polledAtMs - ageSeconds * 1000;
  }
  return undefined;
};

const readWindow = (
  window: CswapWindow | null | undefined,
  tooOld: boolean,
  nowMs: number,
): WindowReading => {
  const resetsAtMs = parseTime(window?.resetsAt);
  const pace = {
    aheadOfPace: window?.aheadOfPace ?? undefined,
    willLastToReset: window?.willLastToReset ?? undefined,
    expectedPct: window?.expectedPct ?? undefined,
    projectedExhaustionAtMs: parseTime(window?.projectedExhaustionAt),
  };
  const unknown = (unknownReason: UnknownReason): WindowReading => ({
    pct: undefined,
    resetsAtMs,
    unknownReason,
    ...pace,
  });

  if (window?.pct === null || window?.pct === undefined)
    return unknown("missing");
  if (resetsAtMs !== undefined && resetsAtMs <= nowMs) return unknown("reset");
  if (tooOld) return unknown("too-old");
  return { pct: window.pct, resetsAtMs, unknownReason: undefined, ...pace };
};

/** Reads the usage of an account. */
export const readAccount = (
  account: CswapAccount,
  context: ReadContext,
): UsageReading => {
  const source: UsageReading["source"] = account.usage
    ? "live"
    : account.lastGoodUsage
      ? "last-good"
      : "none";
  const usage: CswapUsage | null | undefined =
    source === "live"
      ? account.usage
      : source === "last-good"
        ? account.lastGoodUsage
        : undefined;

  // Live usage without a time is taken to be as new as the list
  const fetchedAtMs =
    source === "none"
      ? undefined
      : (readFetchedAt(account, source, context.polledAtMs) ??
        (source === "live" ? context.polledAtMs : undefined));
  const ageMs =
    fetchedAtMs === undefined ? undefined : context.nowMs - fetchedAtMs;
  const tooOld = ageMs !== undefined && ageMs > context.staleAfterMs;

  return {
    source,
    fetchedAtMs,
    stale:
      source === "last-good" ||
      (ageMs !== undefined && ageMs > STALE_MARKER_MS),
    fiveHour: readWindow(usage?.fiveHour, tooOld, context.nowMs),
    sevenDay: readWindow(usage?.sevenDay, tooOld, context.nowMs),
    scoped: (usage?.scoped ?? []).map((scoped) => ({
      name: scoped.name,
      window: readWindow(scoped, tooOld, context.nowMs),
    })),
  };
};

/** Reads the active account of a list, if there is one. */
export const readActiveAccount = (
  list: CswapList,
  context: ReadContext,
): { account: CswapAccount; reading: UsageReading } | undefined => {
  const account = getActiveAccount(list);
  return account && { account, reading: readAccount(account, context) };
};

/** `6%`, or a dash when the number is unknown. */
export const formatWindowPercent = (window: WindowReading): string =>
  window.pct === undefined ? "–" : formatPercent(window.pct);

/** Whether `formatWindows` has a number to show. */
export const hasKnownWindow = (
  reading: UsageReading,
  showWeekly: boolean,
): boolean =>
  reading.fiveHour.pct !== undefined ||
  (showWeekly && reading.sevenDay.pct !== undefined);

/** `6% · 18%`, with the weekly window left out when not wanted. */
export const formatWindows = (
  reading: UsageReading,
  showWeekly: boolean,
): string => {
  const parts = [formatWindowPercent(reading.fiveHour)];
  if (showWeekly) parts.push(formatWindowPercent(reading.sevenDay));
  return parts.join(" · ");
};

/** The level of the highest number we know. Unknown numbers do not count. */
export const getUsageLevel = (
  reading: UsageReading,
  showWeekly: boolean,
  thresholds: UsageThresholds,
): UsageLevel => {
  const values = [
    reading.fiveHour.pct,
    showWeekly ? reading.sevenDay.pct : undefined,
  ].filter((pct): pct is number => pct !== undefined);
  return getLevel(Math.max(0, ...values), thresholds);
};
