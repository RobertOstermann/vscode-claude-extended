import { MINUTE_MS, parseTime } from "@/common/time";

/**
 * When to ask cswap again. Pure. cswap does its own backing off per account
 * (see the plan), so the job here is to not ask more often than is useful.
 */

const FAILURE_BASE_MS = 30_000;
const FAILURE_MAX_MS = 10 * MINUTE_MS;
const JITTER = 0.2;
/** Wait a little past `usageRetryAt`, so cswap is ready for us. */
const RETRY_MARGIN_MS = 5_000;
/** Never wait longer than this because of `usageRetryAt`, in case it is stale. */
const RETRY_CEILING_MS = 15 * MINUTE_MS;

/**
 * The wait after cswap itself failed: 30 seconds, doubling up to 10 minutes,
 * with some jitter. `failures` is the number of failures in a row (1 or more).
 */
export const getFailureDelayMs = (
  failures: number,
  random: () => number = Math.random,
): number => {
  const base = Math.min(
    FAILURE_MAX_MS,
    FAILURE_BASE_MS * 2 ** Math.max(0, failures - 1),
  );
  const jitter = 1 + (random() * 2 - 1) * JITTER;
  return Math.round(base * jitter);
};

/**
 * The wait after a successful call: the usual interval, or until cswap says it
 * will try again when the active account is backing off.
 */
export const getSuccessDelayMs = (options: {
  intervalMs: number;
  /** `usageRetryAt` of the active account, if it has one. */
  retryAt: string | null | undefined;
  nowMs: number;
}): number => {
  const retryAtMs = parseTime(options.retryAt);
  if (retryAtMs === undefined || retryAtMs <= options.nowMs) {
    return options.intervalMs;
  }
  const untilRetry = retryAtMs - options.nowMs + RETRY_MARGIN_MS;
  return Math.min(RETRY_CEILING_MS, Math.max(options.intervalMs, untilRetry));
};
