import * as vscode from "vscode";

import {
  getAccountName,
  getExpiringLoginMs,
  getOrganizationName,
  isEnterprise,
  sortAccounts,
} from "@/cswap/accounts";
import type { CswapAccount } from "@/cswap/types";
import type {
  DashboardAccount,
  DashboardAccounts,
  DashboardNotice,
  DashboardProblem,
  DashboardWindow,
} from "@/dashboard/protocol";
import {
  describeAccountStatus,
  describeProblem,
  describeUnknownReason,
} from "@/messages/describeError";
import type { PollerState } from "@/status/poller";
import type { ReadContext, WindowReading } from "@/status/reading";
import { readAccount } from "@/status/reading";
import type { UsageThresholds } from "@/status/thresholds";
import type { CostPeriods, CostSummary } from "@/usage/costs";

/** Turns what cswap reported into plain data for the dashboard. */

const toWindow = (
  id: DashboardWindow["id"],
  label: string,
  window: WindowReading,
): DashboardWindow => ({
  id,
  label,
  pct: window.pct === undefined ? undefined : Math.round(window.pct),
  resetsAtMs: window.resetsAtMs,
  unknownText:
    window.pct === undefined
      ? describeUnknownReason(window.unknownReason)
      : undefined,
  expectedPct:
    window.expectedPct === undefined
      ? undefined
      : Math.round(window.expectedPct),
  aheadOfPace: window.aheadOfPace,
  willLastToReset: window.willLastToReset,
  projectedExhaustionAtMs: window.projectedExhaustionAtMs,
});

/** The note of an account. A hint shows like any other information. */
const toNotice = (
  account: CswapAccount,
  nowMs: number,
  locale: string,
): DashboardNotice | undefined => {
  const notice = describeAccountStatus(account, nowMs, locale);
  return (
    notice && {
      ...notice,
      tone: notice.tone === "muted" ? "info" : notice.tone,
    }
  );
};

const toAccount = (
  account: CswapAccount,
  context: ReadContext,
  locale: string,
  cost: CostPeriods | undefined,
): DashboardAccount => {
  const reading = readAccount(account, context);
  const enterprise = isEnterprise(account);
  const windows: DashboardWindow[] =
    reading.source === "none" || enterprise
      ? []
      : [
          toWindow("session", vscode.l10n.t("Session"), reading.fiveHour),
          toWindow("weekly", vscode.l10n.t("Weekly"), reading.sevenDay),
          ...reading.scoped.map(({ name, window }) =>
            toWindow("scoped", name, window),
          ),
        ];
  const hasReading = reading.source !== "none" && !enterprise;
  return {
    number: account.number,
    name: getAccountName(account),
    organization: getOrganizationName(account),
    plan: account.plan?.label,
    active: account.active,
    disabled: account.disabled === true,
    windows,
    enterprise,
    cost: enterprise ? cost : undefined,
    updatedAtMs: hasReading ? reading.fetchedAtMs : undefined,
    staleSinceMs: hasReading && reading.stale ? reading.fetchedAtMs : undefined,
    loginExpiresAtMs: getExpiringLoginMs(account, context.nowMs),
    planExpired: account.plan?.expired === true,
    // Enterprise has no limits, so a missing usage is not worth a notice
    notice:
      enterprise && account.usageStatus !== "relogin_required"
        ? undefined
        : toNotice(account, context.nowMs, locale),
  };
};

/** A problem with cswap, such as it not being installed. */
const toProblem = (state: PollerState): DashboardProblem | undefined =>
  state.error && { kind: state.error.kind, text: describeProblem(state.error) };

/** The accounts for the dashboard, by number. */
export const buildAccounts = (
  state: PollerState,
  context: ReadContext,
  thresholds: UsageThresholds,
  locale: string = vscode.env.language,
  costs?: CostSummary,
): DashboardAccounts => {
  const ordered = state.list ? sortAccounts(state.list.accounts) : [];
  return {
    loading: state.phase === "loading",
    refreshing: state.refreshing,
    accounts: ordered.map((account) =>
      toAccount(
        account,
        context,
        locale,
        // With one account, every request is its own
        costs?.byAccount.get(account.number) ??
          (ordered.length === 1 ? costs?.total : undefined),
      ),
    ),
    problem: toProblem(state),
    polledAtMs: state.polledAtMs,
    thresholds,
  };
};
