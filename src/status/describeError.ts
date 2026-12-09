import * as vscode from "vscode";

import { CswapError } from "@/cswap/errors";
import type { CswapErrorKind } from "@/cswap/types";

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
    : error instanceof Error
      ? error.message
      : String(error);
