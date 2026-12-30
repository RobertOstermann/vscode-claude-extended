import * as vscode from "vscode";

import {
  COMMAND_ADD_ACCOUNT,
  COMMAND_INSTALL_CSWAP,
  COMMAND_OPEN_DASHBOARD,
  COMMAND_OPEN_SETTINGS,
  COMMAND_REFRESH,
  COMMAND_SHOW_OUTPUT,
  COMMAND_SIGN_IN_AGAIN,
  COMMAND_SWITCH_ACCOUNT,
} from "@/commands/ids";
import { formatClock, formatCost, formatDuration } from "@/common/format";
import { SETTING_IDS } from "@/config";
import {
  getAccountDetails,
  getAccountIcon,
  getAccountName,
  getExpiringLoginMs,
  isEnterprise,
  sortAccounts,
} from "@/cswap/accounts";
import type { CswapAccount } from "@/cswap/types";
import {
  describeAccountStatus,
  describeProblem,
  describeUnknownReason,
} from "@/messages/describeError";
import { describeSwitchEffect } from "@/messages/describeSwitchEffect";
import {
  colored,
  commandLink,
  dim,
  escape,
  INDENT,
  usageBar,
} from "@/status/markdown";
import type { PollerState } from "@/status/poller";
import type { ReadContext, WindowReading } from "@/status/reading";
import { readAccount } from "@/status/reading";
import type { UsageLevel, UsageThresholds } from "@/status/thresholds";
import { getLevel } from "@/status/thresholds";
import type { CostPeriods, CostSummary } from "@/usage/costs";

/** Commands the tooltip links to. They must be allowed in `isTrusted`. */
const TRUSTED_COMMANDS = [
  COMMAND_ADD_ACCOUNT,
  COMMAND_INSTALL_CSWAP,
  COMMAND_OPEN_DASHBOARD,
  COMMAND_OPEN_SETTINGS,
  COMMAND_REFRESH,
  COMMAND_SHOW_OUTPUT,
  COMMAND_SIGN_IN_AGAIN,
  COMMAND_SWITCH_ACCOUNT,
];

const LEVEL_COLORS: Record<UsageLevel, string> = {
  normal: "charts-green",
  warning: "charts-yellow",
  critical: "charts-red",
};

const levelColor = (pct: number, thresholds: UsageThresholds): string =>
  LEVEL_COLORS[getLevel(pct, thresholds)];

/**
 * Two lines for a usage window: the percent with a colored bar, then dimmed
 * details such as the reset time and pace, for example `**Session** 6%
 * ▰▱▱▱▱▱▱▱▱▱` and `resets 14:10 (4h 33m)`.
 */
const windowLines = (
  label: string,
  window: WindowReading,
  nowMs: number,
  locale: string,
  thresholds: UsageThresholds,
): string[] => {
  const name = `**${label}**`;
  if (window.pct === undefined) {
    return [
      `${name} --`,
      `${INDENT}${dim(describeUnknownReason(window.unknownReason))}`,
    ];
  }
  const pct = Math.round(window.pct);
  const lines = [
    `${name} ${colored(`**${pct}%**`, levelColor(pct, thresholds))}  ${usageBar(pct, levelColor(pct, thresholds))}`,
  ];
  const details: string[] = [];
  if (window.resetsAtMs !== undefined) {
    details.push(
      dim(
        vscode.l10n.t(
          "resets {0} ({1})",
          formatClock(window.resetsAtMs, nowMs, locale),
          formatDuration(window.resetsAtMs - nowMs),
        ),
      ),
    );
  }
  if (window.expectedPct !== undefined) {
    details.push(
      dim(
        vscode.l10n.t("{0}% expected by now", Math.round(window.expectedPct)),
      ),
    );
  }
  if (window.willLastToReset === false) {
    details.push(
      colored(
        window.projectedExhaustionAtMs !== undefined
          ? vscode.l10n.t(
              "$(warning) on track to run out around {0}",
              formatClock(window.projectedExhaustionAtMs, nowMs, locale),
            )
          : vscode.l10n.t("$(warning) on track to run out before the reset"),
        "charts-red",
      ),
    );
  } else if (window.aheadOfPace) {
    details.push(colored(vscode.l10n.t("ahead of pace"), "charts-yellow"));
  }
  if (details.length > 0) lines.push(`${INDENT}${details.join(dim("  ·  "))}`);
  return lines;
};

/**
 * One dimmed line, for example `Cost today $1.20 · 7 days $8.00 · 30 days
 * $31.00`.
 */
const costLine = (
  label: string,
  periods: CostPeriods,
  locale: string,
): string => {
  const parts = [
    vscode.l10n.t("today {0}", formatCost(periods.today, locale)),
    vscode.l10n.t("7 days {0}", formatCost(periods.week, locale)),
    vscode.l10n.t("30 days {0}", formatCost(periods.month, locale)),
  ];
  return `**${label}**  ${dim(parts.join("  ·  "))}`;
};

const signInLink = (account: CswapAccount): string =>
  commandLink(vscode.l10n.t("Sign in again"), COMMAND_SIGN_IN_AGAIN, [
    account.number,
  ]);

/** Why an account has no usage to show, as a line, or undefined. */
const statusLine = (
  account: CswapAccount,
  nowMs: number,
  locale: string,
): string | undefined => {
  const notice = describeAccountStatus(account, nowMs, locale, escape);
  if (!notice) return undefined;
  if (notice.tone === "muted") return `${INDENT}${dim(notice.text)}`;
  const action = notice.action === "signIn" ? ` ${signInLink(account)}` : "";
  return `$(info) ${notice.text}${action}`;
};

const accountBlock = (
  account: CswapAccount,
  context: ReadContext,
  locale: string,
  thresholds: UsageThresholds,
  costs: CostPeriods | undefined,
): string[] => {
  const reading = readAccount(account, context);
  const details = getAccountDetails(account).map(escape);
  const title = `${getAccountIcon(account)} **${escape(getAccountName(account))}**${
    account.disabled ? `  ·  ${vscode.l10n.t("disabled")}` : ""
  }`;

  const lines = [
    account.active
      ? title
      : `${title}  ·  ${commandLink(
          vscode.l10n.t("$(arrow-swap) Switch"),
          COMMAND_SWITCH_ACCOUNT,
          [account.number],
        )}`,
  ];
  // The organization and plan go under the name, to keep the tooltip narrow.
  if (details.length > 0) {
    lines.push(`${INDENT}${dim(details.join(" · "))}`);
  }

  if (reading.source !== "none" && !isEnterprise(account)) {
    lines.push(
      ...windowLines(
        vscode.l10n.t("Session"),
        reading.fiveHour,
        context.nowMs,
        locale,
        thresholds,
      ),
      ...windowLines(
        vscode.l10n.t("Weekly"),
        reading.sevenDay,
        context.nowMs,
        locale,
        thresholds,
      ),
    );
    for (const { name, window } of reading.scoped) {
      lines.push(
        ...windowLines(escape(name), window, context.nowMs, locale, thresholds),
      );
    }
    if (reading.stale && reading.fetchedAtMs !== undefined) {
      lines.push(
        `$(history) ${vscode.l10n.t(
          "Reading from {0} ago",
          formatDuration(context.nowMs - reading.fetchedAtMs),
        )}`,
      );
    }
  }
  if (costs) {
    lines.push(costLine(vscode.l10n.t("Cost"), costs, locale));
  }
  // Enterprise has no usage limits, so a missing usage is not worth a notice
  const status =
    isEnterprise(account) && account.usageStatus !== "relogin_required"
      ? undefined
      : statusLine(account, context.nowMs, locale);
  if (status) lines.push(status);
  if (account.plan?.expired) {
    lines.push(
      colored(`$(error) ${vscode.l10n.t("Plan expired.")}`, "charts-red"),
    );
  }
  const loginExpiresAtMs = getExpiringLoginMs(account, context.nowMs);
  if (loginExpiresAtMs !== undefined) {
    const warning = colored(
      `$(key) ${vscode.l10n.t(
        "Login expires {0}",
        formatClock(loginExpiresAtMs, context.nowMs, locale),
      )}`,
      "charts-yellow",
    );
    // The line about an expired login already has the link
    lines.push(
      account.usageStatus === "relogin_required"
        ? warning
        : `${warning} ${signInLink(account)}`,
    );
  }
  return lines;
};

/** The message when cswap could not be reached, or has no accounts. */
const errorNotice = (state: PollerState): string | undefined => {
  if (!state.error) return undefined;
  const problem = describeProblem(state.error, escape);
  switch (state.error.kind) {
    case "not-installed":
      return `${problem} ${vscode.l10n.t("If it is installed somewhere else,")} ${commandLink(
        vscode.l10n.t("set its path"),
        COMMAND_OPEN_SETTINGS,
        [SETTING_IDS.executablePath],
      )}. ${commandLink(vscode.l10n.t("Install cswap"), COMMAND_INSTALL_CSWAP)}`;
    case "no-accounts":
      return `${problem} ${commandLink(vscode.l10n.t("Sign in to an account"), COMMAND_ADD_ACCOUNT)}`;
    default:
      return `${problem} ${commandLink(vscode.l10n.t("Show log"), COMMAND_SHOW_OUTPUT)}`;
  }
};

/** Builds the tooltip: every account with its usage, and links to switch. */
export const buildTooltip = (
  state: PollerState,
  context: ReadContext,
  thresholds: UsageThresholds,
  costs?: CostSummary,
): vscode.MarkdownString => {
  const locale = vscode.env.language;
  const md = new vscode.MarkdownString(undefined, true);
  md.supportHtml = true;
  md.isTrusted = { enabledCommands: TRUSTED_COMMANDS };

  const sections: string[] = [];
  const notice = errorNotice(state);
  if (notice) sections.push(`$(warning) ${notice}`);

  if (state.list) {
    for (const account of sortAccounts(state.list.accounts)) {
      sections.push(
        accountBlock(
          account,
          context,
          locale,
          thresholds,
          costs?.byAccount.get(account.number),
        ).join("  \n"),
      );
    }
    // The total is shown when the accounts do not each have their own cost
    if (
      costs &&
      (state.list.accounts.length > 1 || costs.byAccount.size === 0)
    ) {
      sections.push(
        costLine(vscode.l10n.t("Cost, all accounts"), costs.total, locale),
      );
    }
  } else if (state.phase === "loading") {
    sections.push(vscode.l10n.t("Loading usage..."));
  }

  const footer = [
    commandLink(vscode.l10n.t("$(graph) Dashboard"), COMMAND_OPEN_DASHBOARD),
    commandLink(vscode.l10n.t("$(refresh) Refresh"), COMMAND_REFRESH),
  ];
  if (state.list) {
    footer.push(
      commandLink(
        vscode.l10n.t("$(arrow-swap) Switch account..."),
        COMMAND_SWITCH_ACCOUNT,
      ),
    );
  }
  if (state.polledAtMs !== undefined) {
    footer.push(
      vscode.l10n.t(
        "Updated {0}",
        formatClock(state.polledAtMs, context.nowMs, locale),
      ),
    );
  }
  const switchHint =
    state.list && state.list.accounts.length > 1
      ? `${dim(describeSwitchEffect())}  \n`
      : "";
  sections.push(switchHint + footer.join("  ·  "));

  md.appendMarkdown(sections.join("\n\n---\n\n"));
  return md;
};
