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
