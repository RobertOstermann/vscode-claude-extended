import { estimateCost } from "@/usage/pricing";
import type { SessionOwner, UsageRecord } from "@/usage/types";

/** Estimated cost in US dollars for the periods the tooltip shows. */
export type CostPeriods = { today: number; week: number; month: number };

export type CostAccount = {
  number: number;
  organizationUuid: string | undefined;
};

/** The costs of the tooltip. */
export type CostSummary = {
  /** Every request, from every account. */
  total: CostPeriods;
  /**
   * By account number. Accounts in the same organization cannot be told apart,
   * so they are left out, as are accounts without an organization.
   */
  byAccount: Map<number, CostPeriods>;
};

const DAY_MS = 24 * 60 * 60_000;

const emptyPeriods = (): CostPeriods => ({ today: 0, week: 0, month: 0 });

const addTo = (
  periods: CostPeriods,
  cost: number,
  ageMs: number,
  startOfTodayMs: number,
  timeMs: number,
): void => {
  if (timeMs >= startOfTodayMs) periods.today += cost;
  if (ageMs < 7 * DAY_MS) periods.week += cost;
  if (ageMs < 30 * DAY_MS) periods.month += cost;
};

/**
 * Today (since local midnight), the last 7 days, and the last 30 days. Requests
 * of a model without a known price are left out.
 */
export const summarizeCosts = (
  records: readonly UsageRecord[],
  owners: ReadonlyMap<string, SessionOwner>,
  accounts: readonly CostAccount[],
  nowMs: number,
): CostSummary => {
  const now = new Date(nowMs);
  const startOfTodayMs = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();

  const accountsByOrganization = new Map<string, number[]>();
  for (const account of accounts) {
    if (!account.organizationUuid) continue;
    const numbers = accountsByOrganization.get(account.organizationUuid) ?? [];
    numbers.push(account.number);
    accountsByOrganization.set(account.organizationUuid, numbers);
  }
  const byOrganization = new Map<string, CostPeriods>();
  const total = emptyPeriods();

  for (const record of records) {
    const ageMs = nowMs - record.timestampMs;
    if (ageMs >= 30 * DAY_MS || record.timestampMs > nowMs) continue;
    const cost = estimateCost(record.model, record.tokens);
    if (cost === undefined) continue;
    addTo(total, cost, ageMs, startOfTodayMs, record.timestampMs);
    const organization = owners.get(record.sessionId)?.organizationUuid;
    if (organization && accountsByOrganization.has(organization)) {
      const periods = byOrganization.get(organization) ?? emptyPeriods();
      byOrganization.set(organization, periods);
      addTo(periods, cost, ageMs, startOfTodayMs, record.timestampMs);
    }
  }

  const byAccount = new Map<number, CostPeriods>();
  for (const [organization, numbers] of accountsByOrganization) {
    if (numbers.length !== 1) continue;
    byAccount.set(
      numbers[0]!,
      byOrganization.get(organization) ?? emptyPeriods(),
    );
  }
  return { total, byAccount };
};
