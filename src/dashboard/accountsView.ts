import * as vscode from "vscode";

import {
  getAccountName,
  getActiveAccount,
  getOrganizationName,
} from "@/cswap/accounts";
import type { CswapAccount } from "@/cswap/types";
import type {
  DashboardAccount,
  DashboardAccounts,
  DashboardNotice,
  DashboardProblem,
  DashboardWindow,
} from "@/dashboard/protocol";
import { describeCswapFailure } from "@/status/describeError";
import { formatClock, parseTime } from "@/status/format";
import type { PollerState } from "@/status/poller";
import type { ReadContext, WindowReading } from "@/status/reading";
import { readAccount } from "@/status/reading";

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
    window.pct !== undefined
      ? undefined
      : window.unknownReason === "reset"
        ? vscode.l10n.t("reset, waiting for a new reading")
        : window.unknownReason === "too-old"
          ? vscode.l10n.t("reading too old")
          : vscode.l10n.t("unknown"),
  expectedPct:
    window.expectedPct === undefined
      ? undefined
      : Math.round(window.expectedPct),
  aheadOfPace: window.aheadOfPace,
  willLastToReset: window.willLastToReset,
  projectedExhaustionAtMs: window.projectedExhaustionAtMs,
});

/** Why an account has no usage, in plain words. */
export const describeAccountStatus = (
  account: CswapAccount,
  nowMs: number,
  locale: string,
): DashboardNotice | undefined => {
  switch (account.usageStatus) {
    case "ok":
      return undefined;
    case "unavailable": {
      if (account.usageError === "http-429") {
        const retryAt = parseTime(account.usageRetryAt);
        return {
          tone: "warning",
          text:
            retryAt !== undefined && retryAt > nowMs
              ? vscode.l10n.t(
                  "Rate limited by Anthropic. Trying again around {0}.",
                  formatClock(retryAt, nowMs, locale),
                )
              : vscode.l10n.t("Rate limited by Anthropic. Trying again soon."),
        };
      }
      if (account.usageError) {
        return {
          tone: "warning",
          text: vscode.l10n.t("Usage unavailable ({0}).", account.usageError),
        };
      }
      return {
        tone: "info",
        text: account.active
          ? vscode.l10n.t("Usage unavailable.")
          : vscode.l10n.t("Usage shows while active."),
      };
    }
    case "token_expired":
      return {
        tone: "info",
        text: vscode.l10n.t("The login token expired. cswap will renew it."),
      };
    case "relogin_required":
      return {
        tone: "error",
        text: vscode.l10n.t("Login expired."),
        action: "signIn",
      };
    case "keychain_unavailable":
      return {
        tone: "warning",
        text: vscode.l10n.t("The keychain could not be read."),
      };
    case "foreign_credential":
      return {
        tone: "warning",
        text: vscode.l10n.t("Claude Code is signed in as a different account."),
      };
    case "no_credentials":
      return { tone: "warning", text: vscode.l10n.t("No saved login.") };
    case "api_key":
      return {
        tone: "info",
        text: vscode.l10n.t(
          "API key account, there is no usage limit to show.",
        ),
      };
    default:
      return { tone: "info", text: vscode.l10n.t("Usage unavailable.") };
  }
};

const toAccount = (
  account: CswapAccount,
  context: ReadContext,
  locale: string,
): DashboardAccount => {
  const reading = readAccount(account, context);
  const windows: DashboardWindow[] =
    reading.source === "none"
      ? []
      : [
          toWindow("session", vscode.l10n.t("Session"), reading.fiveHour),
          toWindow("weekly", vscode.l10n.t("Weekly"), reading.sevenDay),
          ...reading.scoped.map(({ name, window }) =>
            toWindow("scoped", name, window),
          ),
        ];
  const hasReading = reading.source !== "none";
  return {
    number: account.number,
    name: getAccountName(account),
    organization: getOrganizationName(account),
    plan: account.plan?.label,
    active: account.active,
    disabled: account.disabled === true,
    windows,
    staleSinceMs: hasReading && reading.stale ? reading.fetchedAtMs : undefined,
    loginExpiresAtMs: parseTime(account.loginExpiresAt),
    planExpired: account.plan?.expired === true,
    notice: describeAccountStatus(account, context.nowMs, locale),
  };
};

/** A problem with cswap, such as it not being installed. */
const toProblem = (state: PollerState): DashboardProblem | undefined => {
  if (!state.error) return undefined;
  return {
    kind: state.error.kind,
    text:
      state.error.kind === "no-accounts"
        ? vscode.l10n.t(
            "cswap has no accounts yet. If Claude Code is already signed in, run `cswap add` in a terminal.",
          )
        : state.error.kind === "not-installed"
          ? vscode.l10n.t(
              "cswap was not found. It can be installed with `uv tool install claude-swap` (or `pipx install claude-swap`).",
            )
          : vscode.l10n.t(
              "Could not reach cswap: {0}",
              describeCswapFailure(state.error.kind, state.error.message),
            ),
  };
};

/** The accounts for the dashboard: the active one first. */
export const buildAccounts = (
  state: PollerState,
  context: ReadContext,
  thresholds: { warning: number; critical: number },
  locale: string = vscode.env.language,
): DashboardAccounts => {
  const list = state.list;
  const active = list && getActiveAccount(list);
  const ordered = list
    ? [...list.accounts].sort(
        (a, b) =>
          Number(b === active) - Number(a === active) || a.number - b.number,
      )
    : [];
  return {
    loading: state.phase === "loading",
    refreshing: state.refreshing,
    accounts: ordered.map((account) => toAccount(account, context, locale)),
    problem: toProblem(state),
    polledAtMs: state.polledAtMs,
    thresholds,
  };
};
