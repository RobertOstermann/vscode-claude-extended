import { beforeEach, describe, expect, it, vi } from "vitest";

import { getActiveAccount } from "@/cswap/accounts";
import type { ClaudeUsageCache } from "@/usage/claudeCache";
import type { RunClaude } from "@/usage/claudeRefresh";
import { createClaudeRefresher, needsRefresh } from "@/usage/claudeRefresh";
import { loadList } from "~/helpers";

const list = loadList("list-ok.json");
const fetchedAt = Date.parse(getActiveAccount(list)!.usageFetchedAt!);
const MINUTE = 60_000;
const oldMs = fetchedAt + 20 * MINUTE;

const ANSWER = JSON.stringify({ num_turns: 0, total_cost_usd: 0 });

const named = (at: number): ClaudeUsageCache => ({
  fetchedAt: at,
  data: {},
  account: {
    email: "someone@example.com",
    organizationUuid: undefined,
    organizationName: undefined,
  },
});

describe("needsRefresh", () => {
  it("asks only when the reading is old", () => {
    expect(needsRefresh(list, [], fetchedAt + MINUTE)).toBe(false);
    expect(needsRefresh(list, [], oldMs)).toBe(true);
  });

  it("asks without a list", () => {
    expect(needsRefresh(undefined, [], oldMs)).toBe(true);
  });

  it("does not ask when Claude Code has just read the usage", () => {
    expect(needsRefresh(list, [named(oldMs - MINUTE)], oldMs)).toBe(false);
  });

  it("asks when a window has reset since the reading", () => {
    const resetMs = Date.parse(
      getActiveAccount(list)!.usage!.fiveHour!.resetsAt!,
    );
    const recent = structuredClone(list);
    getActiveAccount(recent)!.usageFetchedAt = new Date(
      resetMs - MINUTE,
    ).toISOString();
    expect(needsRefresh(recent, [], resetMs + MINUTE)).toBe(true);
  });
});

describe("createClaudeRefresher", () => {
  let nowMs: number;
  const run = vi.fn<RunClaude>();

  const make = (isEnabled = true) =>
    createClaudeRefresher({
      isEnabled: () => isEnabled,
      getExecutable: () => "claude",
      getDirectory: () => "/claude",
      run,
      now: () => nowMs,
    });

  beforeEach(() => {
    nowMs = oldMs;
    run.mockReset();
    run.mockResolvedValue(ANSWER);
  });

  it("runs /usage, at most once in ten minutes", async () => {
    const refresher = make();
    expect(await refresher.refresh(list, [])).toBe(true);
    expect(run.mock.calls[0]?.[1]).toContain("/usage");
    nowMs += 5 * MINUTE;
    expect(await refresher.refresh(list, [])).toBe(false);
    nowMs += 5 * MINUTE;
    expect(await refresher.refresh(list, [])).toBe(true);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("does nothing when turned off", async () => {
    expect(await make(false).refresh(list, [])).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });

  it("looks in the usual folders when claude is not on the PATH", async () => {
    run.mockRejectedValueOnce(
      Object.assign(new Error("missing"), { code: "ENOENT" }),
    );
    expect(await make().refresh(list, [])).toBe(true);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("stops for good when a model was called", async () => {
    run.mockResolvedValue(
      JSON.stringify({ num_turns: 1, total_cost_usd: 0.01 }),
    );
    const refresher = make();
    expect(await refresher.refresh(list, [])).toBe(false);
    nowMs += 60 * MINUTE;
    expect(await refresher.refresh(list, [])).toBe(false);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
