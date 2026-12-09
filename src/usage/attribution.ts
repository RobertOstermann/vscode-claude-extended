import { getAccountName } from "@/cswap/accounts";
import type { CswapAccount } from "@/cswap/types";
import type { SessionOwner, UsageRecord } from "@/usage/types";

/**
 * Splits the usage by account. The logs do not name an account on a request,
 * but Claude Code writes a `session-owner` entry for each session, with the
 * organization it ran under. cswap lists the organization of each of its
 * accounts, so a session belongs to the account with the same organization.
 * Pure: this does not import `vscode`.
 */

/** Every account, whatever it is. */
export const ALL_ACCOUNTS = "all";

/**
 * Sessions that belong to none of the accounts cswap lists: an account that was
 * removed, a login without an organization, or a session with no owner entry.
 */
export const OTHER_SESSIONS = "other";

/** An account of cswap, as far as the usage is concerned. */
export type AttributionAccount = {
  number: number;
  name: string;
  organizationUuid: string | undefined;
};

/** What attribution needs to know about an account of cswap. */
export const toAttributionAccount = (
  account: CswapAccount,
): AttributionAccount => ({
  number: account.number,
  name: getAccountName(account),
  organizationUuid: account.organizationUuid ?? undefined,
});

/**
 * The accounts of each organization, in the order they come. Accounts without
 * an organization are left out: no session can be traced to them.
 */
export const groupByOrganization = (
  accounts: readonly AttributionAccount[],
): Map<string, AttributionAccount[]> => {
  const groups = new Map<string, AttributionAccount[]>();
  for (const account of accounts) {
    if (!account.organizationUuid) continue;
    const group = groups.get(account.organizationUuid) ?? [];
    group.push(account);
    groups.set(account.organizationUuid, group);
  }
  return groups;
};

/** One choice of the account filter. */
export type AccountFilterOption = {
  /** `all`, `other`, or an organization id. */
  value: string;
  /** The names of the accounts it stands for, empty for `all` and `other`. */
  names: string[];
};

/**
 * The choices: all accounts, one for each organization of the accounts (two
 * accounts in one organization cannot be told apart, so they share a choice),
 * and the other sessions when there are any.
 */
export const listAccountFilters = (
  accounts: readonly AttributionAccount[],
  records: readonly UsageRecord[],
  owners: ReadonlyMap<string, SessionOwner>,
): AccountFilterOption[] => {
  const byOrganization = groupByOrganization(accounts);
  const options: AccountFilterOption[] = [
    { value: ALL_ACCOUNTS, names: [] },
    ...[...byOrganization].map(([value, group]) => ({
      value,
      names: group.map((account) => account.name),
    })),
  ];
  const known = new Set(byOrganization.keys());
  if (records.some((record) => belongsToOther(record, owners, known))) {
    options.push({ value: OTHER_SESSIONS, names: [] });
  }
  return options;
};

const belongsToOther = (
  record: UsageRecord,
  owners: ReadonlyMap<string, SessionOwner>,
  known: ReadonlySet<string>,
): boolean => {
  const organization = owners.get(record.sessionId)?.organizationUuid;
  return organization === undefined || !known.has(organization);
};

/** The requests of one choice of the filter. */
export const filterByAccount = (
  records: readonly UsageRecord[],
  owners: ReadonlyMap<string, SessionOwner>,
  accounts: readonly AttributionAccount[],
  filter: string,
): readonly UsageRecord[] => {
  if (filter === ALL_ACCOUNTS) return records;
  if (filter === OTHER_SESSIONS) {
    const known = new Set(groupByOrganization(accounts).keys());
    return records.filter((record) => belongsToOther(record, owners, known));
  }
  return records.filter(
    (record) => owners.get(record.sessionId)?.organizationUuid === filter,
  );
};
