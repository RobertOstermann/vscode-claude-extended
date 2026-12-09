import { describe, expect, it } from "vitest";

import { summarizeCosts } from "@/usage/costs";
import type { SessionOwner, UsageRecord } from "@/usage/types";

const now = new Date(2026, 11, 9, 15, 0).getTime();
const HOUR = 60 * 60_000;

const record = (
  sessionId: string,
  timestampMs: number,
  model = "claude-opus-5-5",
): UsageRecord => ({
  key: `${sessionId}-${timestampMs}`,
  timestampMs,
  model,
  sessionId,
  project: "app",
  tokens: {
    input: 1_000_000,
    output: 0,
    cacheRead: 0,
    cacheWrite5m: 0,
    cacheWrite1h: 0,
    webSearches: 0,
  },
});

const owners = new Map<string, SessionOwner>([
  ["a", { sessionId: "a", accountUuid: "x", organizationUuid: "org-a" }],
  ["b", { sessionId: "b", accountUuid: "y", organizationUuid: "org-b" }],
]);

describe("summarizeCosts", () => {
  const records = [
    record("a", now - HOUR),
    record("a", now - 3 * 24 * HOUR),
    record("b", now - 20 * 24 * HOUR),
    record("b", now - 40 * 24 * HOUR),
    record("a", now - HOUR, "unknown-model"),
  ];
  const accounts = [
    { number: 1, name: "account 1", organizationUuid: "org-a" },
    { number: 2, name: "account 2", organizationUuid: "org-b" },
  ];
  const summary = summarizeCosts(records, owners, accounts, now);

  it("adds up today, 7 days, and 30 days", () => {
    const { total } = summary;
    expect(total.today).toBeGreaterThan(0);
    expect(total.week).toBeCloseTo(total.today * 2);
    expect(total.month).toBeCloseTo(total.today * 3);
  });

  it("splits by account", () => {
    const first = summary.byAccount.get(1)!;
    const second = summary.byAccount.get(2)!;
    expect(first.week).toBeCloseTo(summary.total.week);
    expect(first.month).toBeCloseTo(first.today * 2);
    expect(second.today).toBe(0);
    expect(second.month).toBeCloseTo(first.today);
  });

  it("leaves out accounts that share an organization or have none", () => {
    const shared = summarizeCosts(
      records,
      owners,
      [
        { number: 1, name: "account 1", organizationUuid: "org-a" },
        { number: 2, name: "account 2", organizationUuid: "org-a" },
        { number: 3, name: "account 3", organizationUuid: undefined },
      ],
      now,
    );
    expect(shared.byAccount.size).toBe(0);
    expect(shared.total.month).toBeGreaterThan(0);
  });
});
