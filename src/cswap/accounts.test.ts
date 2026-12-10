import { describe, expect, it } from "vitest";

import {
  getAccountDetails,
  getAccountIcon,
  getAccountName,
  getActiveAccount,
  getExpiringLoginMs,
  getOrganizationName,
  isEnterprise,
  sortAccounts,
} from "@/cswap/accounts";
import { loadList } from "~/helpers";

describe("accounts", () => {
  const list = loadList("list-ok.json");

  it("finds the active account", () => {
    expect(getActiveAccount(list)?.number).toBe(1);
  });

  it("falls back to the account marked active", () => {
    expect(
      getActiveAccount({ ...list, activeAccountNumber: undefined })?.number,
    ).toBe(1);
  });

  it("names an account by its alias, or else its email", () => {
    const [first] = list.accounts;
    expect(getAccountName(first!)).toBe("user1@example.com");
    expect(getAccountName({ ...first!, alias: "work" })).toBe("work");
  });

  it("only gives an organization name that says more than the email", () => {
    expect(getOrganizationName(list.accounts[0]!)).toBeUndefined();
    expect(getOrganizationName(list.accounts[1]!)).toBe("Example Org");
  });

  it("orders the accounts by number, whichever one is active", () => {
    const shuffled = {
      ...list,
      activeAccountNumber: 2,
      accounts: [
        { ...list.accounts[0]!, number: 3, active: false },
        { ...list.accounts[1]!, number: 2, active: true },
        { ...list.accounts[0]!, number: 1, active: false },
      ],
    };
    expect(sortAccounts(shuffled.accounts).map((a) => a.number)).toEqual([
      1, 2, 3,
    ]);
    expect(shuffled.accounts.map((a) => a.number)).toEqual([3, 2, 1]);
  });

  it("gives the organization and plan of an account, when it has them", () => {
    expect(getAccountDetails(list.accounts[1]!)).toEqual([
      "Example Org",
      "Enterprise",
    ]);
    expect(
      getAccountDetails({ ...list.accounts[0]!, plan: undefined }),
    ).toEqual([]);
  });

  it("tells Enterprise accounts by their plan", () => {
    expect(isEnterprise(list.accounts[1]!)).toBe(true);
    expect(isEnterprise(list.accounts[0]!)).toBe(false);
    expect(isEnterprise({ ...list.accounts[0]!, plan: undefined })).toBe(false);
  });

  it("marks the active account with a filled circle", () => {
    expect(getAccountIcon(list.accounts[0]!)).toBe("$(circle-filled)");
    expect(getAccountIcon(list.accounts[1]!)).toBe("$(circle-outline)");
  });

  it("gives the login expiry only when it is within a week", () => {
    const nowMs = Date.parse("2026-12-09T12:00:00Z");
    const expiring = (loginExpiresAt: string | null) =>
      getExpiringLoginMs({ ...list.accounts[0]!, loginExpiresAt }, nowMs);
    expect(expiring("2026-12-11T00:00:00Z")).toBe(
      Date.parse("2026-12-11T00:00:00Z"),
    );
    expect(expiring("2026-12-20T00:00:00Z")).toBeUndefined();
    expect(expiring(null)).toBeUndefined();
  });
});
