import * as vscode from "vscode";

import type { CswapClient } from "@/cswap/client";
import type { Poller } from "@/status/poller";

type Dependencies = {
  client: CswapClient;
  poller: Poller;
  log: (message: string) => void;
};

/** The add account command, and what to clean up. */
export type AddAccountCommand = {
  /**
   * Opens a terminal running `cswap login`, which signs in to another account
   * and keeps the active one. With an account number it signs in again to that
   * stored account (`cswap login <number>`).
   */
  run: (account?: unknown) => void;
  dispose: () => void;
};

/**
 * Creates the command. cswap asks for the login in the browser and prints its
 * progress, so it runs in a visible terminal. When the terminal closes the
 * account list is refreshed.
 */
export const createAddAccountCommand = (
  deps: Dependencies,
): AddAccountCommand => {
  let terminal: vscode.Terminal | undefined;

  const closeListener = vscode.window.onDidCloseTerminal((closed) => {
    if (closed !== terminal) return;
    terminal = undefined;
    deps.log("The sign in terminal closed.");
    void deps.poller.refresh();
  });

  return {
    run: (account) => {
      if (terminal) {
        terminal.show();
        return;
      }
      const args =
        typeof account === "number" ? ["login", String(account)] : ["login"];
      deps.log(`Opening a terminal for cswap ${args.join(" ")}.`);
      // The program runs directly, so the path needs no quoting
      terminal = vscode.window.createTerminal({
        name: vscode.l10n.t("Claude Code Extended: Sign in"),
        shellPath: deps.client.resolveExecutable(),
        shellArgs: args,
      });
      terminal.show();
    },
    dispose: () => closeListener.dispose(),
  };
};
