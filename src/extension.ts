import * as vscode from "vscode";

import { createAddAccountCommand } from "@/commands/addAccount";
import { COMMAND_OPEN_DASHBOARD, COMMAND_SHOW_OUTPUT } from "@/commands/ids";
import { createInstallCswapCommand } from "@/commands/installCswap";
import { createRefreshCommand } from "@/commands/refresh";
import { createSwitchAccountCommand } from "@/commands/switchAccount";
import { createLatest } from "@/common/latest";
import { affectsConfig, config, SETTING_IDS } from "@/config";
import { createCswapClient } from "@/cswap/client";
import { createDashboard } from "@/dashboard/panel";
import { output } from "@/output";
import { createPoller } from "@/status/poller";
import { createStatusBar } from "@/status/statusBar";
import { applyClaudeUsage, readClaudeUsageCache } from "@/usage/claudeCache";
import { createCostTracker } from "@/usage/costTracker";
import { createUsageScanner } from "@/usage/scanner";

/** Called by VS Code when the extension activates. */
export function activate(context: vscode.ExtensionContext): void {
  const client = createCswapClient({
    getExecutable: config.executablePath,
    log: output.info,
  });
  const statusBar = createStatusBar();
  // Only the latest state is drawn when its costs come in
  const drawn = createLatest();
  let hasCosts = false;

  const poller = createPoller({
    fetchList: async () => {
      const list = await client.list();
      // Claude Code's own reading is often newer than cswap's
      const cache = await readClaudeUsageCache(config.claudeDirectory());
      return applyClaudeUsage(list, cache, Date.now());
    },
    getIntervalMs: config.pollIntervalMs,
    log: output.info,
    onChange: (state) => {
      dashboard.update();
      installCswap.offerWhenMissing(state);
      const isLatest = drawn.start();
      // The first reading of the logs can take a while: the usage does not
      // wait for it
      if (state.refreshing || !hasCosts) statusBar.update(state);
      if (state.refreshing) return;
      // When a call has ended, the new state is drawn together with its
      // costs, so an open tooltip changes once instead of twice
      void costs.compute(state.list).then((summary) => {
        if (summary) hasCosts = true;
        if (isLatest()) statusBar.update(state, summary);
      });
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
    getDirectory: config.claudeDirectory,
    log: output.info,
  });

  // The tooltip shows estimated costs from the logs
  const costs = createCostTracker({
    scanner,
    log: output.info,
  });

  const dashboard = createDashboard({
    context,
    poller,
    scanner,
    log: output.info,
  });

  context.subscriptions.push(
    output.channel,
    dashboard,
    statusBar,
    { dispose: poller.stop },
    // Each command module registers its own commands
    addAccount,
    installCswap,
    createRefreshCommand(poller),
    createSwitchAccountCommand({
      client,
      poller,
      log: output.info,
      addAccount: () => addAccount.run(),
      installCswap: installCswap.run,
    }),
    vscode.commands.registerCommand(COMMAND_OPEN_DASHBOARD, dashboard.open),
    vscode.commands.registerCommand(COMMAND_SHOW_OUTPUT, output.show),
    vscode.window.onDidChangeWindowState((state) => {
      poller.setFocused(state.focused);
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (!affectsConfig(event)) return;
      statusBar.redraw();
      // A different executable or interval applies right away
      if (
        event.affectsConfiguration(SETTING_IDS.executablePath) ||
        event.affectsConfiguration(SETTING_IDS.pollIntervalSeconds)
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
