import { parseTime, WEEK_MS } from "@/common/time";
import type { CswapAccount, CswapList } from "@/cswap/types";

/** The active account, if cswap reports one. */
export const getActiveAccount = (list: CswapList): CswapAccount | undefined =>
  list.accounts.find(
    (account) => account.number === list.activeAccountNumber,
  ) ?? list.accounts.find((account) => account.active);

/** The name to show for an account: its alias, or its email. */
export const getAccountName = (account: CswapAccount): string =>
  account.alias || account.email;

/** The organization name, when it says more than the email does. */
export const getOrganizationName = (
  account: CswapAccount,
): string | undefined =>
  account.organizationName && account.organizationName !== account.email
    ? account.organizationName
    : undefined;

/**
 * The accounts of a list by number, so their order stays the same whichever one
 * is active.
 */
export const sortAccounts = (accounts: CswapAccount[]): CswapAccount[] =>
  [...accounts].sort((a, b) => a.number - b.number);

/** What to show under an account's name: its organization and plan. */
export const getAccountDetails = (account: CswapAccount): string[] =>
  [getOrganizationName(account), account.plan?.label].filter(
    (text): text is string => Boolean(text),
  );

/**
 * Whether the account is on an Enterprise plan. Those have no usage limits to
 * show, so the cost is shown instead.
 */
export const isEnterprise = (account: CswapAccount): boolean =>
  /enterprise/i.test(account.plan?.label ?? "");

/** A filled circle for the active account, an empty one for the others. */
export const getAccountIcon = (account: CswapAccount): string =>
  account.active ? "$(circle-filled)" : "$(circle-outline)";

/** A login is mentioned when it expires within this time. */
export const LOGIN_WARNING_MS = WEEK_MS;

/** When the login of an account expires, if that is soon enough to mention. */
export const getExpiringLoginMs = (
  account: CswapAccount,
  nowMs: number,
): number | undefined => {
  const expiresAtMs = parseTime(account.loginExpiresAt);
  return expiresAtMs !== undefined && expiresAtMs - nowMs < LOGIN_WARNING_MS
    ? expiresAtMs
    : undefined;
};
