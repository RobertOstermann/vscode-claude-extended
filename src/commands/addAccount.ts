import * as vscode from "vscode";

import { COMMAND_ADD_ACCOUNT, COMMAND_SIGN_IN_AGAIN } from "@/commands/ids";
import { createSingleTerminal } from "@/commands/singleTerminal";
import type { CswapClient } from "@/cswap/client";
import type { Poller } from "@/status/poller";

type Dependencies = {
  client: CswapClient;
  poller: Poller;
  log: (message: string) => void;
};

/** The add account and sign in again commands, and what to clean up. */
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
 * Creates and registers the commands. cswap asks for the login in the browser
 * and prints its progress, so it runs in a visible terminal. When the terminal
 * closes the account list is refreshed.
 */
export const createAddAccountCommand = (
  deps: Dependencies,
): AddAccountCommand => {
  const terminal = createSingleTerminal(() => {
    deps.log("The sign in terminal closed.");
    void deps.poller.refresh();
  });

  const run = (account?: unknown): void => {
    if (terminal.showIfOpen()) return;
    const args =
      typeof account === "number" ? ["login", String(account)] : ["login"];
    deps.log(`Opening a terminal for cswap ${args.join(" ")}.`);
    // The program runs directly, so the path needs no quoting
    terminal.open({
      name: vscode.l10n.t("Claude Code Extended: Sign in"),
      shellPath: deps.client.resolveExecutable(),
      shellArgs: args,
    });
  };

  const registrations = [
    // Adding always adds another account, whatever the caller passes. Signing
    // in again to a stored account is the other command, with its number.
    vscode.commands.registerCommand(COMMAND_ADD_ACCOUNT, () => run()),
    vscode.commands.registerCommand(COMMAND_SIGN_IN_AGAIN, run),
  ];

  return {
    run,
    dispose: () => {
      terminal.dispose();
      for (const registration of registrations) registration.dispose();
    },
  };
};
