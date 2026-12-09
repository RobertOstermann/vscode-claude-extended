import { describe, expect, it } from "vitest";

import {
  ALL_ACCOUNTS,
  filterByAccount,
  groupByOrganization,
  listAccountFilters,
  OTHER_SESSIONS,
  toAttributionAccount,
} from "@/usage/attribution";
import { parseSessionOwner } from "@/usage/parse";
import type { SessionOwner, UsageRecord } from "@/usage/types";
import { loadList } from "~/helpers";

const record = (sessionId: string): UsageRecord => ({
  key: sessionId,
  timestampMs: 0,
  model: "claude-opus-5-5",
  sessionId,
  project: "app",
  tokens: {
    input: 1,
    output: 1,
    cacheRead: 0,
    cacheWrite5m: 0,
    cacheWrite1h: 0,
    webSearches: 0,
  },
});

const owner = (sessionId: string, organizationUuid: string): SessionOwner => ({
  sessionId,
  accountUuid: `account-of-${organizationUuid}`,
  organizationUuid,
});

const records = ["a1", "a2", "b1", "removed", "unowned"].map(record);
const owners = new Map([
  ["a1", owner("a1", "org-a")],
  ["a2", owner("a2", "org-a")],
  ["b1", owner("b1", "org-b")],
  ["removed", owner("removed", "org-gone")],
]);
const accounts = [
  { number: 1, name: "one@example.com", organizationUuid: "org-a" },
  { number: 2, name: "two@example.com", organizationUuid: "org-b" },
  { number: 3, name: "key", organizationUuid: undefined },
];

const ids = (list: readonly UsageRecord[]) => list.map((r) => r.sessionId);

describe("filterByAccount", () => {
  it("keeps everything for all accounts", () => {
    expect(filterByAccount(records, owners, accounts, ALL_ACCOUNTS)).toBe(
      records,
    );
  });

  it("keeps the sessions of one organization", () => {
    expect(ids(filterByAccount(records, owners, accounts, "org-a"))).toEqual([
      "a1",
      "a2",
    ]);
    expect(ids(filterByAccount(records, owners, accounts, "org-b"))).toEqual([
      "b1",
    ]);
  });

  it("puts sessions of removed accounts and without an owner under other sessions", () => {
    expect(
      ids(filterByAccount(records, owners, accounts, OTHER_SESSIONS)),
    ).toEqual(["removed", "unowned"]);
  });
});

describe("listAccountFilters", () => {
  it("lists all accounts, each organization, and the other sessions", () => {
    expect(listAccountFilters(accounts, records, owners)).toEqual([
      { value: ALL_ACCOUNTS, names: [] },
      { value: "org-a", names: ["one@example.com"] },
      { value: "org-b", names: ["two@example.com"] },
      { value: OTHER_SESSIONS, names: [] },
    ]);
  });

  it("shares one choice between accounts of one organization", () => {
    const shared = [
      { number: 1, name: "one", organizationUuid: "org-a" },
      { number: 2, name: "two", organizationUuid: "org-a" },
    ];
    expect(listAccountFilters(shared, [record("a1")], owners)).toEqual([
      { value: ALL_ACCOUNTS, names: [] },
      { value: "org-a", names: ["one", "two"] },
    ]);
  });

  it("leaves out the other sessions when there are none", () => {
    const options = listAccountFilters(
      accounts,
      records.filter((r) => ["a1", "b1"].includes(r.sessionId)),
      owners,
    );
    expect(options.map((o) => o.value)).toEqual([
      ALL_ACCOUNTS,
      "org-a",
      "org-b",
    ]);
  });
});

describe("groupByOrganization", () => {
  it("groups the accounts by organization, and leaves out those without one", () => {
    const shared = [
      ...accounts,
      { number: 4, name: "four", organizationUuid: "org-a" },
    ];
    const groups = groupByOrganization(shared);
    expect([...groups.keys()]).toEqual(["org-a", "org-b"]);
    expect(groups.get("org-a")?.map((a) => a.number)).toEqual([1, 4]);
  });
});

describe("toAttributionAccount", () => {
  it("keeps the number, name, and organization of a cswap account", () => {
    const [first, second] = loadList("list-ok.json").accounts;
    expect(toAttributionAccount({ ...first!, organizationUuid: null })).toEqual(
      { number: 1, name: "user1@example.com", organizationUuid: undefined },
    );
    expect(toAttributionAccount(second!).number).toBe(2);
  });
});

describe("parseSessionOwner", () => {
  it("reads a session-owner line", () => {
    expect(
      parseSessionOwner(
        '{"type":"session-owner","accountUuid":"a","organizationUuid":"o","sessionId":"s"}',
      ),
    ).toEqual({ sessionId: "s", accountUuid: "a", organizationUuid: "o" });
  });

  it("ignores other lines", () => {
    expect(parseSessionOwner('{"type":"user"}')).toBeUndefined();
    expect(parseSessionOwner("session-owner but not json")).toBeUndefined();
    expect(
      parseSessionOwner('{"type":"session-owner","sessionId":"s"}'),
    ).toBeUndefined();
  });
});
