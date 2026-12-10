import * as vscode from "vscode";

/**
 * What switching does, in words. cswap says no restart is needed: Claude Code
 * picks the new login up by itself. On macOS the login is in the Keychain,
 * which Claude Code caches for about 30 seconds.
 */
export const describeSwitchEffect = (): string =>
  process.platform === "darwin"
    ? vscode.l10n.t(
        "After switching, Claude Code picks up the account within about 30 seconds. Reopen its tab to apply it now.",
      )
    : vscode.l10n.t(
        "After switching, Claude Code uses the account from your next message.",
      );
