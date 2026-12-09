import * as vscode from "vscode";

import {
  COMMAND_ADD_ACCOUNT,
  COMMAND_INSTALL_CSWAP,
  COMMAND_OPEN_DASHBOARD,
  COMMAND_REFRESH,
  COMMAND_SHOW_OUTPUT,
  COMMAND_SIGN_IN_AGAIN,
  COMMAND_SWITCH_ACCOUNT,
} from "@/commands/ids";
import {
  getAccountName,
  getActiveAccount,
  getOrganizationName,
} from "@/cswap/accounts";
import type { CswapAccount } from "@/cswap/types";
import { describeCswapFailure } from "@/status/describeError";
import {
  formatClock,
  formatCost,
  formatDuration,
  parseTime,
} from "@/status/format";
import type { PollerState } from "@/status/poller";
import type { ReadContext, WindowReading } from "@/status/reading";
import { readAccount } from "@/status/reading";
import type { CostPeriods, CostSummary } from "@/usage/costs";

/** Commands the tooltip links to. They must be allowed in `isTrusted`. */
const TRUSTED_COMMANDS = [
  COMMAND_ADD_ACCOUNT,
  COMMAND_INSTALL_CSWAP,
  COMMAND_OPEN_DASHBOARD,
  COMMAND_REFRESH,
  COMMAND_SHOW_OUTPUT,
  COMMAND_SIGN_IN_AGAIN,
  COMMAND_SWITCH_ACCOUNT,
  "workbench.action.openSettings",
];

/** Escapes text so it is not read as Markdown. */
const escape = (text: string): string =>
  text.replace(/[\\`*_{}[\]()<>#+\-.!|~]/g, "\\$&");

const commandLink = (
  label: string,
  command: string,
  args?: unknown[],
): string =>
  `[${label}](command:${command}${
    args ? `?${encodeURIComponent(JSON.stringify(args))}` : ""
  })`;

/** The login is mentioned when it expires within this time. */
const LOGIN_WARNING_MS = 7 * 24 * 60 * 60_000;

const BAR_SEGMENTS = 10;

/** Usage levels from which a window turns yellow and red. */
export type TooltipThresholds = { warning: number; critical: number };

const DEFAULT_THRESHOLDS: TooltipThresholds = { warning: 70, critical: 85 };

/** Wraps text in a theme color. Needs `supportHtml` on the Markdown string. */
const colored = (text: string, themeColor: string): string =>
  `<span style="color:var(--vscode-${themeColor});">${text}</span>`;

const levelColor = (pct: number, thresholds: TooltipThresholds): string =>
  pct >= thresholds.critical
    ? "charts-red"
    : pct >= thresholds.warning
      ? "charts-yellow"
      : "charts-green";

/** A small colored bar for a percent, for example `▰▰▱▱▱▱▱▱▱▱`. */
const usageBar = (pct: number, thresholds: TooltipThresholds): string => {
  const filled = Math.round(
    (Math.min(100, Math.max(0, pct)) / 100) * BAR_SEGMENTS,
  );
  return (
    (filled > 0
      ? colored("▰".repeat(filled), levelColor(pct, thresholds))
      : "") +
    (filled < BAR_SEGMENTS
      ? colored("▱".repeat(BAR_SEGMENTS - filled), "descriptionForeground")
      : "")
  );
};

/** Dimmed text for details. */
const dim = (text: string): string => colored(text, "descriptionForeground");

/** Indent for the detail line under a window. */
const INDENT = "&emsp;&ensp;";

/**
 * Two lines for a usage window: the percent with a colored bar, then dimmed
 * details such as the reset time and pace, for example `**Session** 6%
 * ▰▱▱▱▱▱▱▱▱▱` and `resets 14:10 (in 4h 33m)`.
 */
const windowLines = (
  label: string,
  window: WindowReading,
  nowMs: number,
  locale: string,
  thresholds: TooltipThresholds,
): string[] => {
  const name = `**${label}**`;
  if (window.pct === undefined) {
    const reason =
      window.unknownReason === "reset"
        ? vscode.l10n.t("reset, waiting for a new reading")
        : window.unknownReason === "too-old"
          ? vscode.l10n.t("reading too old")
          : vscode.l10n.t("unknown");
    return [`${name} --`, `${INDENT}${dim(reason)}`];
  }
  const pct = Math.round(window.pct);
  const lines = [
    `${name} ${colored(`**${pct}%**`, levelColor(pct, thresholds))}  ${usageBar(pct, thresholds)}`,
  ];
  const details: string[] = [];
  if (window.resetsAtMs !== undefined) {
    details.push(
      dim(
        vscode.l10n.t(
          "resets {0} (in {1})",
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

/** Why an account has no usage to show, in words. */
const explainStatus = (
  account: CswapAccount,
  nowMs: number,
  locale: string,
): string | undefined => {
  switch (account.usageStatus) {
    case "ok":
      return undefined;
    case "unavailable": {
      if (account.usageError === "http-429") {
        const retryAt = parseTime(account.usageRetryAt);
        return retryAt !== undefined && retryAt > nowMs
          ? vscode.l10n.t(
              "Rate limited by Anthropic. Trying again around {0}.",
              formatClock(retryAt, nowMs, locale),
            )
          : vscode.l10n.t("Rate limited by Anthropic. Trying again soon.");
      }
      return account.usageError
        ? vscode.l10n.t("Usage unavailable ({0}).", escape(account.usageError))
        : vscode.l10n.t("Usage unavailable.");
    }
    case "token_expired":
      return vscode.l10n.t("The login token expired. cswap will renew it.");
    case "relogin_required":
      return `${vscode.l10n.t("Login expired.")} ${commandLink(
        vscode.l10n.t("Sign in again"),
        COMMAND_SIGN_IN_AGAIN,
        [account.number],
      )}`;
    case "keychain_unavailable":
      return vscode.l10n.t("The keychain could not be read.");
    case "foreign_credential":
      return vscode.l10n.t("Claude Code is signed in as a different account.");
    case "no_credentials":
      return vscode.l10n.t("No saved login.");
    case "api_key":
      return vscode.l10n.t("API key account, there is no usage limit to show.");
    default:
      return vscode.l10n.t("Usage unavailable.");
  }
};

const accountBlock = (
  account: CswapAccount,
  context: ReadContext,
  locale: string,
  thresholds: TooltipThresholds,
  costs: CostPeriods | undefined,
): string[] => {
  const reading = readAccount(account, context);
  const organization = getOrganizationName(account);
  const details = [organization, account.plan?.label]
    .filter(Boolean)
    .map((text) => escape(text!));
  const title = `${account.active ? "$(circle-filled)" : "$(circle-outline)"} **${escape(getAccountName(account))}**${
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

  if (reading.source !== "none") {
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
  // cswap cannot read the usage of an account that is not active.
  const onlyWhenActive =
    !account.active &&
    account.usageStatus === "unavailable" &&
    !account.usageError &&
    reading.source === "none";
  const explanation = onlyWhenActive
    ? undefined
    : explainStatus(account, context.nowMs, locale);
  if (onlyWhenActive) {
    lines.push(`${INDENT}${dim(vscode.l10n.t("Usage shows while active."))}`);
  } else if (explanation) {
    lines.push(`$(info) ${explanation}`);
  }
  if (account.plan?.expired) {
    lines.push(
      colored(`$(error) ${vscode.l10n.t("Plan expired.")}`, "charts-red"),
    );
  }
  const loginExpiresAtMs = parseTime(account.loginExpiresAt);
  if (
    loginExpiresAtMs !== undefined &&
    loginExpiresAtMs - context.nowMs < LOGIN_WARNING_MS
  ) {
    lines.push(
      colored(
        `$(key) ${vscode.l10n.t(
          "Login expires {0}",
          formatClock(loginExpiresAtMs, context.nowMs, locale),
        )}`,
        "charts-yellow",
      ),
    );
  }
  return lines;
};

/** The message when cswap could not be reached, or has no accounts. */
const errorNotice = (state: PollerState): string | undefined => {
  if (!state.error) return undefined;
  switch (state.error.kind) {
    case "not-installed":
      return `${vscode.l10n.t(
        "cswap was not found. It can be installed with `uv tool install claude-swap` (or `pipx install claude-swap`).",
      )} ${vscode.l10n.t("If it is installed somewhere else,")} ${commandLink(
        vscode.l10n.t("set its path"),
        "workbench.action.openSettings",
        ["claude-extended.executablePath"],
      )}. ${commandLink(vscode.l10n.t("Install cswap"), COMMAND_INSTALL_CSWAP)}`;
    case "no-accounts":
      return `${vscode.l10n.t(
        "cswap has no accounts yet. If Claude Code is already signed in, run `cswap add` in a terminal.",
      )} ${commandLink(vscode.l10n.t("Sign in to an account"), COMMAND_ADD_ACCOUNT)}`;
    default:
      return `${vscode.l10n.t(
        "Could not reach cswap: {0}",
        escape(describeCswapFailure(state.error.kind, state.error.message)),
      )} ${commandLink(vscode.l10n.t("Show log"), COMMAND_SHOW_OUTPUT)}`;
  }
};

/** Builds the tooltip: every account with its usage, and links to switch. */
export const buildTooltip = (
  state: PollerState,
  context: ReadContext,
  thresholds: TooltipThresholds = DEFAULT_THRESHOLDS,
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
    const active = getActiveAccount(state.list);
    const ordered = [...state.list.accounts].sort(
      (a, b) =>
        Number(b === active) - Number(a === active) || a.number - b.number,
    );
    for (const account of ordered) {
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
  sections.push(footer.join("  ·  "));

  md.appendMarkdown(sections.join("\n\n---\n\n"));
  return md;
};
