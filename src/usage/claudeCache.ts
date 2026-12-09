import { readFile } from "fs/promises";
import { join } from "path";
import { z } from "zod";

import { tryParseJson } from "@/common/json";
import { MINUTE_MS, parseTime, WEEK_MS } from "@/common/time";
import { lenient } from "@/common/zod";
import { getActiveAccount } from "@/cswap/accounts";
import type {
  CswapAccount,
  CswapList,
  CswapUsage,
  CswapWindow,
} from "@/cswap/types";
import { readFetchedAt } from "@/status/reading";

/**
 * Claude Code keeps its latest usage reading in `~/.claude/usage-cache.json`.
 * It is refreshed by Claude Code itself, so it is often newer than the reading
 * in cswap's cache, which cswap leaves alone while it backs off from a 429. The
 * file is read only, and it is not documented, so everything here is forgiving:
 * a file that is missing or has another shape is ignored. This does not import
 * `vscode`.
 */

const FILE_NAME = "usage-cache.json";

/** The reset times of the same window may differ by this much. */
const RESET_TOLERANCE_MS = 5 * MINUTE_MS;

const windowSchema = z.object({
  utilization: z.number(),
  utilization_precise: lenient(z.number()),
  resets_at: lenient(z.string()),
});

const cacheSchema = z.object({
  /** When Claude Code read the usage, in epoch milliseconds. */
  fetchedAt: z.number(),
  data: z.object({
    five_hour: lenient(windowSchema),
    seven_day: lenient(windowSchema),
    seven_day_opus: lenient(windowSchema),
    seven_day_sonnet: lenient(windowSchema),
  }),
});

/** The parsed cache file. */
export type ClaudeUsageCache = z.infer<typeof cacheSchema>;

/** Parses the text of the cache file, or returns undefined. */
export const parseClaudeUsageCache = (
  text: string,
): ClaudeUsageCache | undefined => {
  const parsed = cacheSchema.safeParse(tryParseJson(text));
  return parsed.success ? parsed.data : undefined;
};

/** Reads the cache file of a Claude folder, or undefined when there is none. */
export const readClaudeUsageCache = async (
  directory: string,
): Promise<ClaudeUsageCache | undefined> => {
  try {
    return parseClaudeUsageCache(
      await readFile(join(directory, FILE_NAME), "utf8"),
    );
  } catch {
    return undefined;
  }
};

type CacheWindow = z.infer<typeof windowSchema>;

const toWindow = (
  window: CacheWindow,
  nowMs: number,
  weekly: boolean,
): CswapWindow => {
  const pct = window.utilization_precise ?? window.utilization;
  const resetsAtMs = parseTime(window.resets_at);
  const result: CswapWindow = {
    pct,
    resetsAt: window.resets_at ?? null,
    countdown: null,
    clock: null,
    expectedPct: null,
    aheadOfPace: null,
    projectedExhaustionAt: null,
    willLastToReset: null,
  };
  if (!weekly || resetsAtMs === undefined) return result;
  const startMs = resetsAtMs - WEEK_MS;
  const elapsedMs = nowMs - startMs;
  if (elapsedMs <= 0 || elapsedMs > WEEK_MS) return result;
  const expectedPct = (elapsedMs / WEEK_MS) * 100;
  result.expectedPct = expectedPct;
  result.aheadOfPace = pct > expectedPct;
  if (pct > 0) {
    const exhaustionMs = startMs + (elapsedMs * 100) / pct;
    result.projectedExhaustionAt = new Date(exhaustionMs).toISOString();
    result.willLastToReset = exhaustionMs >= resetsAtMs;
  }
  return result;
};

const toUsage = (cache: ClaudeUsageCache, nowMs: number): CswapUsage => {
  const { data } = cache;
  const scoped = [
    { name: "Opus", window: data.seven_day_opus },
    { name: "Sonnet", window: data.seven_day_sonnet },
  ].flatMap(({ name, window }) =>
    window ? [{ name, ...toWindow(window, nowMs, false) }] : [],
  );
  return {
    fiveHour: data.five_hour ? toWindow(data.five_hour, nowMs, false) : null,
    sevenDay: data.seven_day ? toWindow(data.seven_day, nowMs, true) : null,
    scoped,
  };
};

const isSameReset = (aMs: number, bMs: number): boolean =>
  Math.abs(aMs - bMs) <= RESET_TOLERANCE_MS;

/**
 * Whether the cache is about the account cswap reports as active. Right after a
 * switch the file may still hold the previous account's numbers, so when cswap
 * knows a reset time that differs from the cache's, the cache is not used
 * (unless that window has already reset, which makes cswap's time old).
 */
const matchesAccount = (
  cswapWindow: CswapWindow | null | undefined,
  cacheWindow: CacheWindow | null | undefined,
  nowMs: number,
): boolean => {
  const known = parseTime(cswapWindow?.resetsAt);
  const cached = parseTime(cacheWindow?.resets_at);
  if (known === undefined || cached === undefined) return true;
  if (known <= nowMs) return true;
  return isSameReset(known, cached);
};

/**
 * Whether the cache matches the reset times of another account than the active
 * one. Claude Code sessions that were started before a switch keep using the
 * old login and keep writing its numbers to the file, so the file may describe
 * an account that is no longer active. A switch to an account without limits
 * (for example an Enterprise seat) leaves nothing to compare against on the
 * active account, so the other accounts are checked too.
 */
const matchesOtherAccount = (
  list: CswapList,
  active: CswapAccount,
  cache: ClaudeUsageCache,
  nowMs: number,
): boolean =>
  list.accounts.some((account) => {
    if (account.number === active.number) return false;
    const usage = account.usage ?? account.lastGoodUsage;
    const pairs = [
      [usage?.fiveHour, cache.data.five_hour],
      [usage?.sevenDay, cache.data.seven_day],
    ] as const;
    const comparable = pairs.filter(
      ([known, cached]) =>
        parseTime(known?.resetsAt) !== undefined &&
        parseTime(cached?.resets_at) !== undefined,
    );
    return (
      comparable.length > 0 &&
      comparable.every(([known, cached]) => {
        const knownMs = parseTime(known?.resetsAt)!;
        if (knownMs <= nowMs) return false;
        return isSameReset(knownMs, parseTime(cached?.resets_at)!);
      })
    );
  });

/**
 * Replaces the usage of the active account with Claude Code's own reading when
 * that is newer than cswap's. Other accounts are left as cswap gave them, since
 * the file only describes the signed-in account.
 */
export const applyClaudeUsage = (
  list: CswapList,
  cache: ClaudeUsageCache | undefined,
  nowMs: number,
): CswapList => {
  const active = getActiveAccount(list);
  if (!active || !cache) return list;
  if (!cache.data.five_hour && !cache.data.seven_day) return list;
  // A reading from the future means a wrong clock; do not trust it.
  if (cache.fetchedAt > nowMs + MINUTE_MS) return list;

  const cswapUsage = active.usage ?? active.lastGoodUsage;
  const cswapFetchedAt = cswapUsage
    ? readFetchedAt(active, active.usage ? "live" : "last-good", nowMs)
    : undefined;
  if (cswapFetchedAt !== undefined && cache.fetchedAt <= cswapFetchedAt) {
    return list;
  }
  if (
    !matchesAccount(cswapUsage?.fiveHour, cache.data.five_hour, nowMs) ||
    !matchesAccount(cswapUsage?.sevenDay, cache.data.seven_day, nowMs)
  ) {
    return list;
  }
  if (matchesOtherAccount(list, active, cache, nowMs)) return list;

  return {
    ...list,
    accounts: list.accounts.map((account) =>
      account.number === active.number
        ? {
            ...account,
            usageStatus: "ok",
            usage: toUsage(cache, nowMs),
            usageError: null,
            usageRetryAt: null,
            usageFetchedAt: new Date(cache.fetchedAt).toISOString(),
            usageAgeSeconds: Math.max(0, (nowMs - cache.fetchedAt) / 1000),
          }
        : account,
    ),
  };
};
