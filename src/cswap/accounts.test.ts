import { describe, expect, it } from "vitest";

import {
  getAccountName,
  getActiveAccount,
  getOrganizationName,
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
});
