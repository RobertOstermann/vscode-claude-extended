import { describe, expect, it, vi } from "vitest";

import { createCostTracker } from "@/usage/costTracker";
import type { ScanResult } from "@/usage/scanner";
import type { UsageRecord } from "@/usage/types";
import { loadList } from "~/helpers";

const nowMs = new Date(2026, 11, 9, 15, 0).getTime();

const record: UsageRecord = {
  key: "r1",
  timestampMs: nowMs - 60_000,
  model: "claude-opus-5-5",
  sessionId: "s1",
  project: "app",
  tokens: {
    input: 1_000_000,
    output: 0,
    cacheRead: 0,
    cacheWrite5m: 0,
    cacheWrite1h: 0,
    webSearches: 0,
  },
};

describe("createCostTracker", () => {
  const setup = (scan: () => Promise<ScanResult>) => {
    const log = vi.fn<(message: string) => void>();
    const tracker = createCostTracker({
      scanner: { scan },
      log,
      now: () => nowMs,
    });
    return { tracker, log };
  };

  it("returns the costs, split by the accounts of the list", async () => {
    const list = loadList("list-ok.json");
    const organization = list.accounts[1]!.organizationUuid!;
    const { tracker } = setup(async () => ({
      records: [record],
      titles: new Map(),
      owners: new Map([
        [
          "s1",
          { sessionId: "s1", accountUuid: "a", organizationUuid: organization },
        ],
      ]),
    }));

    const costs = await tracker.compute(list);

    if (!costs) throw new Error("expected costs");
    expect(costs.total.today).toBeGreaterThan(0);
    expect(costs.byAccount.get(2)?.today).toBe(costs.total.today);
  });

  it("works out the total without a list", async () => {
    const { tracker } = setup(async () => ({
      records: [record],
      titles: new Map(),
      owners: new Map(),
    }));
    const costs = await tracker.compute(undefined);
    expect(costs?.byAccount.size).toBe(0);
  });

  it("logs a failed scan and returns no costs", async () => {
    const { tracker, log } = setup(() =>
      Promise.reject(new Error("no access")),
    );
    expect(await tracker.compute(undefined)).toBeUndefined();
    expect(log).toHaveBeenCalledWith(
      "Could not read the usage logs: no access",
    );
  });
});
