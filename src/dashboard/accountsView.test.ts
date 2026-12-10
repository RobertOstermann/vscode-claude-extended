import { describe, expect, it } from "vitest";

import { buildAccounts } from "@/dashboard/accountsView";
import type { PollerState } from "@/status/poller";
import { loadList } from "~/helpers";

const fetchedAtMs = Date.parse("2026-12-09T15:35:45Z");
const thresholds = { warning: 70, critical: 85 };

const stateOf = (overrides: Partial<PollerState>): PollerState => ({
  phase: "ready",
  list: undefined,
  polledAtMs: fetchedAtMs + 1000,
  error: undefined,
  nextRunAtMs: undefined,
  refreshing: false,
  ...overrides,
});

const build = (state: PollerState, minutes = 1) =>
  buildAccounts(
    state,
    {
      nowMs: fetchedAtMs + minutes * 60_000,
      polledAtMs: state.polledAtMs,
      staleAfterMs: 30 * 60_000,
    },
    thresholds,
    "en-US",
  );

describe("Enterprise accounts", () => {
  const list = loadList("list-ok.json");
  const periods = { today: 1.5, week: 8, month: 31 };
  const result = buildAccounts(
    stateOf({ list }),
    {
      nowMs: fetchedAtMs + 60_000,
      polledAtMs: fetchedAtMs + 1000,
      staleAfterMs: 30 * 60_000,
    },
    thresholds,
    "en-US",
    { total: periods, byAccount: new Map([[2, periods]]) },
  );

  it("show their cost instead of limits", () => {
    const enterprise = result.accounts.find((a) => a.number === 2)!;
    expect(enterprise.enterprise).toBe(true);
    expect(enterprise.windows).toEqual([]);
    expect(enterprise.notice).toBeUndefined();
    expect(enterprise.cost).toEqual(periods);
  });

  it("leave other accounts alone", () => {
    const pro = result.accounts.find((a) => a.number === 1)!;
    expect(pro.enterprise).toBe(false);
    expect(pro.cost).toBeUndefined();
    expect(pro.windows.length).toBeGreaterThan(0);
  });
});

describe("buildAccounts", () => {
  const result = build(stateOf({ list: loadList("list-ok.json") }));

  it("lists the active account first with its windows", () => {
    expect(result.accounts.map((a) => a.number)).toEqual([1, 2]);
    const [active] = result.accounts;
    expect(active?.windows.map((w) => [w.id, w.pct])).toEqual([
      ["session", 6],
      ["weekly", 18],
    ]);
    expect(active?.windows[1]?.expectedPct).toBe(50);
    expect(active?.notice).toBeUndefined();
  });

  it("gives the time of the reading, and no time without one", () => {
    expect(result.accounts[0]?.updatedAtMs).toBe(fetchedAtMs);
    expect(result.accounts[0]?.staleSinceMs).toBeUndefined();
    expect(result.accounts[1]?.updatedAtMs).toBeUndefined();
  });

  it("puts the organization and plan on the account", () => {
    const second = result.accounts[1];
    expect(second?.organization).toBe("Example Org");
    expect(second?.plan).toBe("Enterprise");
  });

  it("says that an inactive account shows usage while active", () => {
    const list = loadList("list-ok.json");
    list.accounts[1]!.plan = { label: "Max", expired: false };
    const { accounts } = build(stateOf({ list }));
    expect(accounts[1]?.windows).toEqual([]);
    expect(accounts[1]?.notice).toEqual({
      tone: "info",
      text: "Usage shows while active.",
    });
  });

  it("gives the login expiry only when it is soon", () => {
    expect(result.accounts[0]?.loginExpiresAtMs).toBeUndefined();
    const list = loadList("list-ok.json");
    list.accounts[0]!.loginExpiresAt = "2026-12-11T00:00:00Z";
    expect(build(stateOf({ list })).accounts[0]?.loginExpiresAtMs).toBe(
      Date.parse("2026-12-11T00:00:00Z"),
    );
  });

  it("explains an unknown number", () => {
    const old = build(stateOf({ list: loadList("list-ok.json") }), 45);
    expect(old.accounts[0]?.windows[0]).toMatchObject({
      pct: undefined,
      unknownText: "reading too old",
    });
  });

  it("offers to sign in when the login expired", () => {
    const rateLimited = build(
      stateOf({ list: loadList("synthetic-rate-limited.json") }),
      6,
    );
    const expired = rateLimited.accounts.find(
      (a) => a.notice?.action === "signIn",
    );
    expect(expired?.notice?.tone).toBe("error");
  });

  it("describes a problem with cswap", () => {
    const failed = build(
      stateOf({ error: { kind: "not-installed", message: "x" } }),
    );
    expect(failed.accounts).toEqual([]);
    expect(failed.problem?.kind).toBe("not-installed");
    expect(failed.problem?.text).toContain("cswap was not found.");
  });

  it("passes the loading and refreshing state on", () => {
    const loading = build(stateOf({ phase: "loading", refreshing: true }));
    expect(loading.loading).toBe(true);
    expect(loading.refreshing).toBe(true);
    expect(loading.thresholds).toEqual(thresholds);
  });
});
