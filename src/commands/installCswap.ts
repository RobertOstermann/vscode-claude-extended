import * as vscode from "vscode";

import { COMMAND_ADD_ACCOUNT, COMMAND_INSTALL_CSWAP } from "@/commands/ids";
import { createSingleTerminal } from "@/commands/singleTerminal";
import { openSetting, SETTING_IDS } from "@/config";
import type { CswapClient } from "@/cswap/client";
import {
  CSWAP_HOME_URL,
  describeInstallCommand,
  findInstaller,
  UV_INSTALL_URL,
} from "@/cswap/installer";
import type { Poller, PollerState } from "@/status/poller";

type Dependencies = {
  client: CswapClient;
  poller: Poller;
  context: vscode.ExtensionContext;
  log: (message: string) => void;
};

/** The install command, and what to clean up. */
export type InstallCswapCommand = {
  /**
   * Installs cswap, after asking. It runs in a terminal you can see, and only
   * when you confirm the exact command.
   */
  run: () => Promise<void>;
  /** Offers to install cswap, once, when it is missing. Call on every change. */
  offerWhenMissing: (state: PollerState) => void;
  dispose: () => void;
};

/** Remembers that the offer was dismissed for good. */
const DISMISSED_KEY = "claude-extended.installOfferDismissed";

/**
 * Creates and registers the command that installs cswap with `uv` (or `pipx`).
 * It never installs the installer itself: without either, it opens the
 * instructions.
 */
export const createInstallCswapCommand = (
  deps: Dependencies,
): InstallCswapCommand => {
  let offeredThisSession = false;

  /** After the terminal closes: check that it worked, and say what is next. */
  const afterInstall = async (exitCode: number | undefined): Promise<void> => {
    await deps.poller.refresh();
    const kind = deps.poller.getState().error?.kind;
    deps.log(`Installing cswap ended (exit code ${exitCode ?? "unknown"}).`);

    if (kind !== "not-installed") {
      if (kind === "no-accounts") {
        const signIn = vscode.l10n.t("Sign in");
        const choice = await vscode.window.showInformationMessage(
          vscode.l10n.t("cswap is installed. Next, sign in to an account."),
          signIn,
        );
        if (choice === signIn) {
          await vscode.commands.executeCommand(COMMAND_ADD_ACCOUNT);
        }
      } else {
        void vscode.window.showInformationMessage(
          vscode.l10n.t("cswap is installed."),
        );
      }
      return;
    }

    const openSettings = vscode.l10n.t("Set the path");
    const choice = await vscode.window.showWarningMessage(
      exitCode
        ? vscode.l10n.t(
            "Installing cswap failed (exit code {0}). See the terminal output.",
            exitCode,
          )
        : vscode.l10n.t(
            "cswap was installed, but it is not on your PATH yet. Restart your editor, or set the path to it.",
          ),
      openSettings,
    );
    if (choice === openSettings) {
      await openSetting(SETTING_IDS.executablePath);
    }
  };

  const terminal = createSingleTerminal((exitCode) => {
    void afterInstall(exitCode);
  });

  const run = async (): Promise<void> => {
    if (terminal.showIfOpen()) return;

    const installer = await findInstaller();
    if (!installer) {
      deps.log("No installer (uv or pipx) was found.");
      const openUv = vscode.l10n.t("How to install uv");
      const openCswap = vscode.l10n.t("About cswap");
      const choice = await vscode.window.showWarningMessage(
        vscode.l10n.t(
          "To install cswap you need uv or pipx, and neither was found.",
        ),
        openUv,
        openCswap,
      );
      if (choice) {
        await vscode.env.openExternal(
          vscode.Uri.parse(choice === openUv ? UV_INSTALL_URL : CSWAP_HOME_URL),
        );
      }
      return;
    }

    const command = describeInstallCommand(installer);
    const install = vscode.l10n.t("Install");
    const choice = await vscode.window.showInformationMessage(
      vscode.l10n.t("Install cswap?"),
      {
        modal: true,
        detail: vscode.l10n.t(
          "This runs `{0}` in a terminal. It downloads the claude-swap package from PyPI and installs it for your user.",
          command,
        ),
      },
      install,
    );
    if (choice !== install) return;

    deps.log(`Running: ${command}`);
    terminal.open({
      name: vscode.l10n.t("Claude Code Extended: Install cswap"),
      shellPath: installer.executable,
      shellArgs: installer.args,
    });
  };

  const offerWhenMissing = (state: PollerState): void => {
    if (
      offeredThisSession ||
      state.error?.kind !== "not-installed" ||
      deps.context.globalState.get<boolean>(DISMISSED_KEY)
    ) {
      return;
    }
    offeredThisSession = true;

    const install = vscode.l10n.t("Install");
    const never = vscode.l10n.t("Don't ask again");
    void vscode.window
      .showInformationMessage(
        vscode.l10n.t(
          "Claude Code Extended needs cswap to show your usage. Install it now?",
        ),
        install,
        never,
      )
      .then((choice) => {
        if (choice === install) void run();
        if (choice === never) {
          void deps.context.globalState.update(DISMISSED_KEY, true);
        }
      });
  };

  const registration = vscode.commands.registerCommand(
    COMMAND_INSTALL_CSWAP,
    run,
  );

  return {
    run,
    offerWhenMissing,
    dispose: () => {
      terminal.dispose();
      registration.dispose();
    },
  };
};
