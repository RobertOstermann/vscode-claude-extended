import * as vscode from "vscode";

import { COMMAND_SWITCH_ACCOUNT } from "@/commands/ids";
import { toErrorMessage } from "@/common/errors";
import { config } from "@/config";
import {
  getAccountDetails,
  getAccountIcon,
  getAccountName,
  sortAccounts,
} from "@/cswap/accounts";
import type { CswapClient } from "@/cswap/client";
import type { CswapAccount } from "@/cswap/types";
import { describeError } from "@/messages/describeError";
import type { Poller } from "@/status/poller";
import { formatWindows, readAccount } from "@/status/reading";

type Dependencies = {
  client: CswapClient;
  poller: Poller;
  log: (message: string) => void;
  /** Opens the sign in terminal, for the "Add New Account..." item. */
  addAccount: () => void;
  /** Offers to install cswap, for when the status bar is clicked without it. */
  installCswap: () => Promise<void>;
};

type AccountItem = vscode.QuickPickItem & { account: CswapAccount };
type AddItem = vscode.QuickPickItem & { account?: undefined };

/**
 * What switching does, in words. cswap says no restart is needed: Claude Code
 * picks the new login up by itself. On macOS the login is in the Keychain,
 * which Claude Code caches for about 30 seconds.
 */
const describeSwitchEffect = (): string =>
  process.platform === "darwin"
    ? vscode.l10n.t(
        "Claude Code picks it up within about 30 seconds. Reopen its tab to apply it now.",
      )
    : vscode.l10n.t("Claude Code uses it from your next message.");

/** Asks which account to switch to, or to add one. Undefined means cancelled. */
const pickAccount = async (
  accounts: CswapAccount[],
  poller: Poller,
): Promise<CswapAccount | "add" | undefined> => {
  const context = config.readContext(poller.getState().polledAtMs);
  const accountItems: AccountItem[] = sortAccounts(accounts).map((account) => {
    const reading = readAccount(account, context);
    return {
      account,
      label: `${getAccountIcon(account)} ${getAccountName(account)}`,
      description: getAccountDetails(account).join(" · "),
      detail:
        reading.source === "none"
          ? vscode.l10n.t("Usage unavailable")
          : formatWindows(reading, true),
    };
  });
  const addItem: AddItem = {
    label: `$(add) ${vscode.l10n.t("Add New Account...")}`,
  };
  const items: (AccountItem | AddItem | vscode.QuickPickItem)[] = [
    ...accountItems,
    { label: "", kind: vscode.QuickPickItemKind.Separator },
    addItem,
  ];
  const picked = await vscode.window.showQuickPick(items, {
    title: vscode.l10n.t("Switch Claude account"),
    placeHolder: vscode.l10n.t("Choose the account to switch to"),
    matchOnDescription: true,
  });
  if (!picked) return undefined;
  return picked === addItem ? "add" : (picked as AccountItem).account;
};

/** The switch command, and what to clean up. */
export type SwitchAccountCommand = {
  /**
   * Switches to an account. The status bar tooltip passes an account number;
   * the Command Palette passes nothing, which opens a quick pick.
   */
  run: (target?: unknown) => Promise<void>;
  dispose: () => void;
};

/** Creates and registers the switch command. */
export const createSwitchAccountCommand = (
  deps: Dependencies,
): SwitchAccountCommand => {
  const run = async (target?: unknown): Promise<void> => {
    const list = deps.poller.getState().list;
    if (!list) {
      if (deps.poller.getState().error?.kind === "not-installed") {
        await deps.installCswap();
        return;
      }
      // Nothing to choose from yet: refresh, which also explains what is wrong
      await deps.poller.refresh({ manual: true });
      return;
    }

    const picked =
      typeof target === "number"
        ? list.accounts.find((candidate) => candidate.number === target)
        : await pickAccount(list.accounts, deps.poller);
    if (picked === "add") {
      deps.addAccount();
      return;
    }
    const account = picked;
    if (!account || account.active) return;

    const name = getAccountName(account);
    try {
      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Window,
          title: vscode.l10n.t("Switching to {0}...", name),
        },
        () => deps.client.switchTo(account.number),
      );
      deps.log(`Switched to account ${account.number}.`);
      vscode.window.setStatusBarMessage(
        `${vscode.l10n.t("Switched to {0}.", name)} ${describeSwitchEffect()}`,
        8000,
      );
    } catch (error) {
      deps.log(
        `Switching to account ${account.number} failed: ${toErrorMessage(error)}`,
      );
      const message = describeError(error);
      void vscode.window.showErrorMessage(
        vscode.l10n.t("Could not switch to {0}: {1}", name, message),
      );
    }
    await deps.poller.refresh();
  };

  const registration = vscode.commands.registerCommand(
    COMMAND_SWITCH_ACCOUNT,
    run,
  );
  return { run, dispose: () => registration.dispose() };
};
