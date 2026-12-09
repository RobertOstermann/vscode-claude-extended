import * as vscode from "vscode";

import { toErrorMessage } from "@/common/errors";
import { formatClock } from "@/common/format";
import { parseTime } from "@/common/time";
import { CswapError } from "@/cswap/errors";
import { getInstallCommandText } from "@/cswap/installer";
import type { CswapAccount, CswapErrorKind } from "@/cswap/types";
import type { UnknownReason } from "@/status/reading";

/**
 * The translated texts the status bar tooltip and the dashboard share, so both
 * say the same thing. Values that come from cswap pass through `quote`, which
 * the tooltip uses to escape Markdown.
 */

type Quote = (text: string) => string;

const asIs: Quote = (text) => text;

/**
 * A translated message for a failure. Only `failed` shows cswap's own message
 * (in English), as that is the one text we cannot translate.
 */
export const describeCswapFailure = (
  kind: CswapErrorKind,
  message: string,
): string => {
  switch (kind) {
    case "not-installed":
      return vscode.l10n.t("cswap was not found.");
    case "timeout":
      return vscode.l10n.t("cswap took too long to answer.");
    case "bad-output":
      return vscode.l10n.t(
        "cswap printed something unexpected. See the log for details.",
      );
    case "no-accounts":
      return vscode.l10n.t("cswap has no accounts yet.");
    case "failed":
      return message;
  }
};

/** Describes any error thrown while running cswap. */
export const describeError = (error: unknown): string =>
  error instanceof CswapError
    ? describeCswapFailure(error.kind, error.message)
    : toErrorMessage(error);

/**
 * What is wrong when cswap could not be used at all: it is missing, has no
 * accounts, or failed. The caller adds the action that may fix it.
 */
export const describeProblem = (
  error: { kind: CswapErrorKind; message: string },
  quote: Quote = asIs,
): string => {
  switch (error.kind) {
    case "not-installed":
      return vscode.l10n.t(
        "cswap was not found. It can be installed with `{0}` (or `{1}`).",
        getInstallCommandText("uv"),
        getInstallCommandText("pipx"),
      );
    case "no-accounts":
      return vscode.l10n.t(
        "cswap has no accounts yet. If Claude Code is already signed in, run `cswap add` in a terminal.",
      );
    default:
      return vscode.l10n.t(
        "Could not reach cswap: {0}",
        quote(describeCswapFailure(error.kind, error.message)),
      );
  }
};

/** Why the percent of a usage window is not shown, in words. */
export const describeUnknownReason = (
  reason: UnknownReason | undefined,
): string => {
  switch (reason) {
    case "reset":
      return vscode.l10n.t("reset, waiting for a new reading");
    case "too-old":
      return vscode.l10n.t("reading too old");
    default:
      return vscode.l10n.t("unknown");
  }
};

/** A note about an account's usage. */
export type AccountNotice = {
  /** `muted` is a hint rather than a problem. */
  tone: "muted" | "info" | "warning" | "error";
  text: string;
  /** What may fix it: signing in to the account again. */
  action?: "signIn";
};

/** Why an account has no usage to show, or undefined when it has. */
export const describeAccountStatus = (
  account: CswapAccount,
  nowMs: number,
  locale: string,
  quote: Quote = asIs,
): AccountNotice | undefined => {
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
          text: vscode.l10n.t(
            "Usage unavailable ({0}).",
            quote(account.usageError),
          ),
        };
      }
      // cswap cannot read the usage of an account that is not active
      return account.active
        ? { tone: "info", text: vscode.l10n.t("Usage unavailable.") }
        : { tone: "muted", text: vscode.l10n.t("Usage shows while active.") };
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
