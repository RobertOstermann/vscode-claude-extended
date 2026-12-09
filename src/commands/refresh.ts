import * as vscode from "vscode";

import { COMMAND_REFRESH } from "@/commands/ids";
import type { Poller } from "@/status/poller";

/** The refresh command, and what to clean up. */
export type RefreshCommand = {
  /** Asks cswap again now, unless it was asked a moment ago. */
  run: () => Promise<void>;
  dispose: () => void;
};

/** Creates and registers the refresh command. */
export const createRefreshCommand = (poller: Poller): RefreshCommand => {
  const run = async (): Promise<void> => {
    await poller.refresh({ manual: true });
  };
  const registration = vscode.commands.registerCommand(COMMAND_REFRESH, run);
  return { run, dispose: () => registration.dispose() };
};
