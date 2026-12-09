import * as vscode from "vscode";

import {
  COMMAND_ADD_ACCOUNT,
  COMMAND_INSTALL_CSWAP,
  COMMAND_SHOW_OUTPUT,
  COMMAND_SIGN_IN_AGAIN,
  COMMAND_SWITCH_ACCOUNT,
} from "@/commands/ids";
import { config } from "@/config";
import { buildAccounts } from "@/dashboard/accountsView";
import { buildDashboardHtml, createNonce } from "@/dashboard/html";
import { buildLabels } from "@/dashboard/labels";
import type {
  DashboardUsage,
  HostMessage,
  WebviewMessage,
} from "@/dashboard/protocol";
import { isWebviewMessage, USAGE_RANGES } from "@/dashboard/protocol";
import type { Poller } from "@/status/poller";
import { summarize } from "@/usage/aggregate";
import type { UsageScanner } from "@/usage/scanner";
import type { UsageRange, UsageRecord } from "@/usage/types";

const VIEW_TYPE = "claude-extended.dashboard";
const RANGE_KEY = "dashboardRange";
const DEFAULT_RANGE: UsageRange = "30d";
/** The logs are read again when the dashboard comes back after this long. */
const RESCAN_AFTER_MS = 60_000;

/** The dashboard: a webview with the accounts and the usage from the logs. */
export type Dashboard = {
  /** Opens the dashboard, or brings the open one to the front. */
  open: () => void;
  /** Sends new account data to the open dashboard. */
  update: () => void;
  dispose: () => void;
};

type Dependencies = {
  context: vscode.ExtensionContext;
  poller: Poller;
  scanner: UsageScanner;
  log: (message: string) => void;
};

export const createDashboard = (deps: Dependencies): Dashboard => {
  const { context, poller, scanner, log } = deps;
  let panel: vscode.WebviewPanel | undefined;
  let records: UsageRecord[] | undefined;
  let scannedAtMs = 0;
  let scanning = false;

  const readRange = (): UsageRange => {
    const stored = context.globalState.get<string>(RANGE_KEY);
    return USAGE_RANGES.find((range) => range === stored) ?? DEFAULT_RANGE;
  };
  let range = readRange();

  const post = (message: HostMessage): void => {
    void panel?.webview.postMessage(message);
  };

  const postAccounts = (): void => {
    const state = poller.getState();
    post({
      type: "accounts",
      accounts: buildAccounts(
        state,
        {
          nowMs: Date.now(),
          polledAtMs: state.polledAtMs,
          staleAfterMs: config.staleAfterMs(),
        },
        {
          warning: config.warningThreshold(),
          critical: config.criticalThreshold(),
        },
      ),
    });
  };

  const postUsage = (): void => {
    const usage: DashboardUsage = records
      ? {
          status: "ready",
          summary: summarize(records, range, Date.now()),
          scannedAtMs,
        }
      : { status: "loading" };
    post({ type: "usage", usage });
  };

  /** Reads the logs (only the changed ones) and sends the summary. */
  const scan = async (): Promise<void> => {
    if (scanning) return;
    scanning = true;
    if (!records) postUsage();
    try {
      records = await scanner.scan();
      scannedAtMs = Date.now();
      postUsage();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      log(`Could not read the usage logs: ${message}`);
      post({ type: "usage", usage: { status: "error", message } });
    } finally {
      scanning = false;
    }
  };

  const handleMessage = (message: WebviewMessage): void => {
    switch (message.type) {
      case "ready":
        post({
          type: "init",
          labels: buildLabels(),
          locale: vscode.env.language,
          range,
        });
        postAccounts();
        postUsage();
        void scan();
        break;
      case "refresh":
        void poller.refresh({ manual: true });
        void scan();
        break;
      case "setRange":
        range = message.range;
        void context.globalState.update(RANGE_KEY, range);
        postUsage();
        break;
      case "switchAccount":
        void vscode.commands.executeCommand(
          COMMAND_SWITCH_ACCOUNT,
          message.number,
        );
        break;
      case "signIn":
        void vscode.commands.executeCommand(
          COMMAND_SIGN_IN_AGAIN,
          message.number,
        );
        break;
      case "addAccount":
        void vscode.commands.executeCommand(COMMAND_ADD_ACCOUNT);
        break;
      case "installCswap":
        void vscode.commands.executeCommand(COMMAND_INSTALL_CSWAP);
        break;
      case "showOutput":
        void vscode.commands.executeCommand(COMMAND_SHOW_OUTPUT);
        break;
    }
  };

  const createPanel = (): vscode.WebviewPanel => {
    const webviewRoot = vscode.Uri.joinPath(
      context.extensionUri,
      "dist",
      "webview",
    );
    const created = vscode.window.createWebviewPanel(
      VIEW_TYPE,
      vscode.l10n.t("Claude Code Usage"),
      vscode.ViewColumn.Active,
      { enableScripts: true, localResourceRoots: [webviewRoot] },
    );
    created.iconPath = vscode.Uri.joinPath(
      context.extensionUri,
      "images",
      "icon.png",
    );
    created.webview.html = buildDashboardHtml({
      title: vscode.l10n.t("Claude Code Usage"),
      language: vscode.env.language,
      nonce: createNonce(),
      cspSource: created.webview.cspSource,
      scriptUri: created.webview
        .asWebviewUri(vscode.Uri.joinPath(webviewRoot, "main.js"))
        .toString(),
      styleUri: created.webview
        .asWebviewUri(vscode.Uri.joinPath(webviewRoot, "main.css"))
        .toString(),
    });

    created.webview.onDidReceiveMessage((message: unknown) => {
      if (isWebviewMessage(message)) handleMessage(message);
    });
    created.onDidChangeViewState(({ webviewPanel }) => {
      if (webviewPanel.visible && Date.now() - scannedAtMs > RESCAN_AFTER_MS) {
        postAccounts();
        void scan();
      }
    });
    created.onDidDispose(() => {
      panel = undefined;
    });
    return created;
  };

  return {
    open: () => {
      if (panel) {
        panel.reveal();
        return;
      }
      panel = createPanel();
    },
    update: () => {
      if (panel) postAccounts();
    },
    dispose: () => panel?.dispose(),
  };
};
