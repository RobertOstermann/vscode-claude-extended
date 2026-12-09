import * as vscode from "vscode";

import { createAddAccountCommand } from "@/commands/addAccount";
import {
  COMMAND_ADD_ACCOUNT,
  COMMAND_INSTALL_CSWAP,
  COMMAND_OPEN_DASHBOARD,
  COMMAND_REFRESH,
  COMMAND_SHOW_OUTPUT,
  COMMAND_SIGN_IN_AGAIN,
  COMMAND_SWITCH_ACCOUNT,
} from "@/commands/ids";
import { createInstallCswapCommand } from "@/commands/installCswap";
import { createRefreshCommand } from "@/commands/refresh";
import { createSwitchAccountCommand } from "@/commands/switchAccount";
import { affectsConfig, config, CONFIG_SECTION } from "@/config";
import { createCswapClient } from "@/cswap/client";
import { SUPPORTED_SCHEMA_VERSION } from "@/cswap/types";
import { createDashboard } from "@/dashboard/panel";
import { output } from "@/output";
import type { PollerState } from "@/status/poller";
import { createPoller } from "@/status/poller";
import { createStatusBar } from "@/status/statusBar";
import { applyClaudeUsage, readClaudeUsageCache } from "@/usage/claudeCache";
import { summarizeCosts } from "@/usage/costs";
import { createUsageScanner, resolveClaudeDirectory } from "@/usage/scanner";

/** Called by VS Code when the extension activates. */
export function activate(context: vscode.ExtensionContext): void {
  const client = createCswapClient({
    getExecutable: config.executablePath,
    log: output.info,
  });
  const statusBar = createStatusBar();

  let warnedAboutSchema = false;
  const poller = createPoller({
    fetchList: async () => {
      const list = await client.list();
      // Claude Code's own reading is often newer than cswap's
      const cache = await readClaudeUsageCache(
        resolveClaudeDirectory(config.claudeDirectory()),
      );
      return applyClaudeUsage(list, cache, Date.now());
    },
    getIntervalMs: config.pollIntervalMs,
    log: output.info,
    onChange: (state) => {
      statusBar.update(state);
      dashboard.update();
      void refreshCosts(state);
      installCswap.offerWhenMissing(state);
      const version = state.list?.schemaVersion;
      if (
        !warnedAboutSchema &&
        version !== undefined &&
        version !== SUPPORTED_SCHEMA_VERSION
      ) {
        warnedAboutSchema = true;
        output.info(
          `cswap uses schema version ${version}, expected ${SUPPORTED_SCHEMA_VERSION}. Trying anyway.`,
        );
      }
    },
  });

  const addAccount = createAddAccountCommand({
    client,
    poller,
    log: output.info,
  });

  const installCswap = createInstallCswapCommand({
    client,
    poller,
    context,
    log: output.info,
  });

  const scanner = createUsageScanner({
    getDirectory: () => resolveClaudeDirectory(config.claudeDirectory()),
    log: output.info,
  });

  // The tooltip shows estimated costs from the logs. Only changed logs are read.
  const refreshCosts = async (state: PollerState): Promise<void> => {
    try {
      const { records, owners } = await scanner.scan();
      statusBar.setCosts(
        summarizeCosts(
          records,
          owners,
          (state.list?.accounts ?? []).map((account) => ({
            number: account.number,
            organizationUuid: account.organizationUuid ?? undefined,
          })),
          Date.now(),
        ),
      );
    } catch (error) {
      output.info(
        `Could not read the usage logs: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  };

  const dashboard = createDashboard({
    context,
    poller,
    scanner,
    log: output.info,
  });

  context.subscriptions.push(
    output.channel,
    dashboard,
    addAccount,
    installCswap,
    statusBar,
    { dispose: poller.stop },
    vscode.commands.registerCommand(COMMAND_OPEN_DASHBOARD, dashboard.open),
    vscode.commands.registerCommand(
      COMMAND_REFRESH,
      createRefreshCommand(poller),
    ),
    vscode.commands.registerCommand(
      COMMAND_SWITCH_ACCOUNT,
      createSwitchAccountCommand({
        client,
        poller,
        log: output.info,
        addAccount: addAccount.run,
        installCswap: installCswap.run,
      }),
    ),
    vscode.commands.registerCommand(COMMAND_ADD_ACCOUNT, () => {
      addAccount.run();
    }),
    vscode.commands.registerCommand(COMMAND_SIGN_IN_AGAIN, addAccount.run),
    vscode.commands.registerCommand(COMMAND_SHOW_OUTPUT, output.show),
    vscode.commands.registerCommand(COMMAND_INSTALL_CSWAP, installCswap.run),
    vscode.window.onDidChangeWindowState((state) => {
      poller.setFocused(state.focused);
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (!affectsConfig(event)) return;
      statusBar.redraw();
      // A different executable or interval applies right away
      if (
        event.affectsConfiguration(`${CONFIG_SECTION}.executablePath`) ||
        event.affectsConfiguration(`${CONFIG_SECTION}.pollIntervalSeconds`)
      ) {
        void poller.refresh();
      }
    }),
  );

  poller.setFocused(vscode.window.state.focused);
  poller.start();
}

/** Called by VS Code when the extension deactivates. */
export function deactivate(): void {}
