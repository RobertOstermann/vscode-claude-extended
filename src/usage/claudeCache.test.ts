import { describe, expect, it } from "vitest";

import { getActiveAccount } from "@/cswap/accounts";
import { readAccount } from "@/status/reading";
import {
  applyClaudeUsage,
  getFallbackList,
  parseClaudeConfigUsage,
  parseClaudeUsageCache,
} from "@/usage/claudeCache";
import { loadList } from "~/helpers";

const list = loadList("list-ok.json");
const active = getActiveAccount(list)!;
const cswapFetchedAt = Date.parse(active.usageFetchedAt!);
const nowMs = cswapFetchedAt + 20 * 60_000;

const cacheText = (overrides: Record<string, unknown> = {}): string =>
  JSON.stringify({
    fetchedAt: nowMs - 60_000,
    data: {
      five_hour: {
        utilization: 39,
        utilization_precise: 38.2,
        resets_at: active.usage?.fiveHour?.resetsAt,
      },
      seven_day: {
        utilization: 22,
        utilization_precise: 21.4,
        resets_at: active.usage?.sevenDay?.resetsAt,
      },
      seven_day_opus: null,
    },
    ...overrides,
  });

describe("parseClaudeUsageCache", () => {
  it("parses the file", () => {
    expect(
      parseClaudeUsageCache(cacheText())?.data.five_hour?.utilization,
    ).toBe(39);
  });

  it("ignores text that is not the expected shape", () => {
    expect(parseClaudeUsageCache("nope")).toBeUndefined();
    expect(parseClaudeUsageCache("{}")).toBeUndefined();
  });
});

describe("applyClaudeUsage", () => {
  it("uses the newer reading for the active account", () => {
    const cache = parseClaudeUsageCache(cacheText());
    const result = applyClaudeUsage(list, cache, nowMs);
    const account = getActiveAccount(result)!;
    const reading = readAccount(account, {
      nowMs,
      polledAtMs: nowMs,
      staleAfterMs: 3_600_000,
    });
    expect(reading.fiveHour.pct).toBe(38.2);
    expect(reading.sevenDay.pct).toBe(21.4);
    expect(reading.fetchedAtMs).toBe(nowMs - 60_000);
    expect(reading.stale).toBe(false);
    expect(reading.sevenDay.expectedPct).toBeDefined();
  });

  it("keeps other accounts as they were", () => {
    const cache = parseClaudeUsageCache(cacheText());
    const result = applyClaudeUsage(list, cache, nowMs);
    const others = result.accounts.filter((a) => !a.active);
    expect(others).toEqual(list.accounts.filter((a) => !a.active));
  });

  it("keeps cswap's reading when it is newer", () => {
    const cache = parseClaudeUsageCache(
      cacheText({ fetchedAt: cswapFetchedAt - 1000 }),
    );
    expect(applyClaudeUsage(list, cache, nowMs)).toBe(list);
  });

  it("compares with the time of cswap's last good reading after a failure", () => {
    const failed = structuredClone(list);
    const active = getActiveAccount(failed)!;
    active.lastGoodUsage = active.usage;
    active.lastGoodFetchedAt = new Date(nowMs - 30_000).toISOString();
    active.usage = null;
    active.usageFetchedAt = null;
    active.usageAgeSeconds = null;
    // Claude Code read its usage a minute ago, before cswap's last good reading
    expect(
      applyClaudeUsage(failed, parseClaudeUsageCache(cacheText()), nowMs),
    ).toBe(failed);
  });

  it("ignores a reading whose reset time belongs to another account", () => {
    const cache = parseClaudeUsageCache(
      cacheText({
        data: {
          five_hour: {
            utilization: 90,
            resets_at: new Date(nowMs + 3 * 3_600_000).toISOString(),
          },
        },
      }),
    );
    expect(applyClaudeUsage(list, cache, nowMs)).toBe(list);
  });

  it("ignores a reading of the previous account after a switch to one without usage", () => {
    // Switched to the Enterprise seat, which has no limits, while a Claude Code
    // session still on the Pro login keeps writing the Pro numbers.
    const switched = structuredClone(list);
    switched.activeAccountNumber = 2;
    for (const account of switched.accounts) {
      account.active = account.number === 2;
    }
    const cache = parseClaudeUsageCache(cacheText());
    expect(applyClaudeUsage(switched, cache, nowMs)).toBe(switched);
  });

  it("uses a reading that matches no account after a switch to one without usage", () => {
    const switched = structuredClone(list);
    switched.activeAccountNumber = 2;
    for (const account of switched.accounts) {
      account.active = account.number === 2;
    }
    const cache = parseClaudeUsageCache(
      cacheText({
        data: {
          five_hour: {
            utilization: 12,
            resets_at: new Date(nowMs + 2 * 3_600_000).toISOString(),
          },
        },
      }),
    );
    const result = applyClaudeUsage(switched, cache, nowMs);
    expect(getActiveAccount(result)?.usage?.fiveHour?.pct).toBe(12);
  });

  it("ignores a reading from the future", () => {
    const cache = parseClaudeUsageCache(
      cacheText({ fetchedAt: nowMs + 3_600_000 }),
    );
    expect(applyClaudeUsage(list, cache, nowMs)).toBe(list);
  });

  it("does nothing without a cache", () => {
    expect(applyClaudeUsage(list, undefined, nowMs)).toBe(list);
  });
});

const configText = (
  email: string,
  overrides: Record<string, unknown> = {},
): string =>
  JSON.stringify({
    oauthAccount: { accountUuid: "a", emailAddress: email },
    cachedUsageUtilization: {
      accountUuid: "a",
      fetchedAtMs: nowMs - 60_000,
      utilization: {
        five_hour: {
          utilization: 12,
          resets_at: active.usage?.fiveHour?.resetsAt,
        },
      },
      ...overrides,
    },
  });

describe("parseClaudeConfigUsage", () => {
  it("reads the reading and its account", () => {
    const cache = parseClaudeConfigUsage(configText(active.email));
    expect(cache?.account?.email).toBe(active.email);
    expect(cache?.data.five_hour?.utilization).toBe(12);
  });

  it("ignores a reading of another account than the signed-in one", () => {
    expect(
      parseClaudeConfigUsage(configText(active.email, { accountUuid: "b" })),
    ).toBeUndefined();
  });
});

describe("getFallbackList", () => {
  const own = parseClaudeConfigUsage(configText(active.email))!;
  const other = parseClaudeConfigUsage(configText("other@example.com"))!;

  it("updates the list from before", () => {
    const result = getFallbackList(list, [own], nowMs)!;
    expect(result.accounts).toHaveLength(list.accounts.length);
    expect(getActiveAccount(result)?.usage?.fiveHour?.pct).toBe(12);
  });

  it("shows only the signed-in account without a list", () => {
    const result = getFallbackList(undefined, [own], nowMs)!;
    expect(result.accounts).toHaveLength(1);
    expect(getActiveAccount(result)?.usage?.fiveHour?.pct).toBe(12);
  });

  it("does not show the list from before after the account changed", () => {
    const result = getFallbackList(list, [other], nowMs)!;
    expect(getActiveAccount(result)?.email).toBe("other@example.com");
  });

  it("has nothing without a reading that names its account", () => {
    const unnamed = parseClaudeUsageCache(cacheText())!;
    expect(getFallbackList(undefined, [unnamed], nowMs)).toBeUndefined();
    expect(getFallbackList(undefined, [], nowMs)).toBeUndefined();
  });
});
