import { describe, expect, it } from "vitest";

import { parseList } from "@/cswap/client";
import { CswapError } from "@/cswap/errors";
import { readFixture } from "~/helpers";

const failureOf = (output: string): CswapError => {
  try {
    parseList(output);
  } catch (error) {
    if (error instanceof CswapError) return error;
    throw error;
  }
  throw new Error("Expected parseList to fail");
};

const minimal = (account: object): string =>
  JSON.stringify({
    schemaVersion: 1,
    activeAccountNumber: 1,
    accounts: [
      {
        number: 1,
        email: "a@example.com",
        active: true,
        usageStatus: "ok",
        ...account,
      },
    ],
  });

describe("parseList", () => {
  it("reads real output", () => {
    const list = parseList(readFixture("list-ok.json"));
    expect(list.schemaVersion).toBe(1);
    expect(list.activeAccountNumber).toBe(1);
    expect(list.accounts.map((account) => account.usageStatus)).toEqual([
      "ok",
      "unavailable",
    ]);
    expect(list.accounts[0]?.plan?.label).toBe("Pro");
    expect(list.accounts[1]?.usage ?? undefined).toBeUndefined();
  });

  it("reads the failure fields of a rate limited account", () => {
    const [first, second] = parseList(
      readFixture("synthetic-rate-limited.json"),
    ).accounts;
    expect(first?.usageError).toBe("http-429");
    expect(first?.usageRetryAt).toBe("2026-12-09T15:42:00Z");
    expect(first?.lastGoodUsage?.fiveHour?.pct).toBe(6);
    expect(second?.usageStatus).toBe("relogin_required");
  });

  it("fails with no-accounts when the list is empty", () => {
    expect(failureOf(readFixture("synthetic-empty.json")).kind).toBe(
      "no-accounts",
    );
  });

  it("fails with cswap's own message for an error envelope", () => {
    const error = failureOf(readFixture("synthetic-error.json"));
    expect(error.kind).toBe("failed");
    expect(error.message).toBe("Something went wrong");
  });

  it("fails with bad-output for text that is not JSON", () => {
    expect(failureOf("hello").kind).toBe("bad-output");
    expect(failureOf("").kind).toBe("bad-output");
    expect(failureOf("{ not json }").kind).toBe("bad-output");
  });

  it("fails with bad-output when an essential field is missing", () => {
    expect(
      failureOf('{"schemaVersion":1,"accounts":[{"number":1}]}').kind,
    ).toBe("bad-output");
    expect(failureOf('{"accounts":[]}').kind).toBe("bad-output");
  });

  it("ignores notices printed around the JSON", () => {
    const output = `A new version is available\n${readFixture("list-ok.json")}\nrun cswap upgrade\n`;
    expect(parseList(output).accounts).toHaveLength(2);
  });

  it("turns an unknown usage status into unknown", () => {
    expect(
      parseList(minimal({ usageStatus: "something_new" })).accounts[0]
        ?.usageStatus,
    ).toBe("unknown");
  });

  it("accepts a null percent", () => {
    const list = parseList(
      minimal({ usage: { fiveHour: { pct: null }, sevenDay: { pct: 5 } } }),
    );
    expect(list.accounts[0]?.usage?.fiveHour?.pct).toBeNull();
  });

  it("treats a malformed optional field as missing instead of failing", () => {
    const list = parseList(
      minimal({
        plan: "oops",
        usage: { fiveHour: { pct: "high" } },
        usageRetryAt: 5,
      }),
    );
    const account = list.accounts[0]!;
    expect(account.plan).toBeUndefined();
    expect(account.usage?.fiveHour).toBeUndefined();
    expect(account.usageRetryAt).toBeUndefined();
  });

  it("ignores fields it does not know", () => {
    const list = parseList(minimal({ somethingNew: { a: 1 } }));
    expect(list.accounts[0]).not.toHaveProperty("somethingNew");
  });

  it("reads other schema versions, so the caller can warn", () => {
    const output = minimal({}).replace(
      '"schemaVersion":1',
      '"schemaVersion":2',
    );
    expect(parseList(output).schemaVersion).toBe(2);
  });
});
