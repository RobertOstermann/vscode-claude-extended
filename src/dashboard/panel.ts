import * as vscode from "vscode";

import {
  COMMAND_ADD_ACCOUNT,
  COMMAND_INSTALL_CSWAP,
  COMMAND_SHOW_OUTPUT,
  COMMAND_SIGN_IN_AGAIN,
  COMMAND_SWITCH_ACCOUNT,
} from "@/commands/ids";
import { toErrorMessage } from "@/common/errors";
import { config } from "@/config";
import { buildAccounts } from "@/dashboard/accountsView";
import { buildDashboardHtml, createNonce } from "@/dashboard/html";
import { buildLabels } from "@/dashboard/labels";
import type {
  DashboardAccountOption,
  HostMessage,
  WebviewMessage,
} from "@/dashboard/protocol";
import {
  DEFAULT_RANGE,
  isWebviewMessage,
  USAGE_RANGES,
} from "@/dashboard/protocol";
import { createKeepAwake } from "@/keepAwake/keepAwake";
import { hasWorkingSession } from "@/keepAwake/sessions";
import type { Poller } from "@/status/poller";
import { summarize } from "@/usage/aggregate";
import {
  ALL_ACCOUNTS,
  filterByAccount,
  listAccountFilters,
  OTHER_SESSIONS,
  toAttributionAccount,
} from "@/usage/attribution";
import { summarizeCosts } from "@/usage/costs";
import type { UsageScanner } from "@/usage/scanner";
import type { SessionOwner, UsageRange, UsageRecord } from "@/usage/types";

const VIEW_TYPE = "claude-extended.dashboard";
/** The id of the view in the bottom panel (see `contributes.views`). */
export const PANEL_VIEW_ID = "claude-extended.dashboardView";
const RANGE_KEY = "dashboardRange";
const ACCOUNT_KEY = "dashboardAccount";
/** The logs are read again when the dashboard comes back after this long. */
const RESCAN_AFTER_MS = 60_000;

/** The dashboard: a webview with the accounts and the usage from the logs. */
export type Dashboard = {
  /** Opens the dashboard, or brings the open one to the front. */
  open: () => void;
  /** Shows the dashboard in the bottom panel. */
  showPanel: () => void;
  /** Sends new account data to the open dashboards. */
  update: () => void;
  dispose: () => void;
};

/** A webview that shows the dashboard: the editor tab or the panel view. */
type Target = { webview: vscode.Webview };

type Dependencies = {
  context: vscode.ExtensionContext;
  poller: Poller;
  scanner: UsageScanner;
  log: (message: string) => void;
};

export const createDashboard = (deps: Dependencies): Dashboard => {
  const { context, poller, scanner, log } = deps;
  let panel: vscode.WebviewPanel | undefined;
  let panelView: vscode.WebviewView | undefined;
  const targets = new Set<Target>();
  let records: UsageRecord[] | undefined;
  let owners = new Map<string, SessionOwner>();
  let titles = new Map<string, string>();
  let scannedAtMs = 0;
  let scanning = false;

  const readRange = (): UsageRange => {
    const stored = context.globalState.get<string>(RANGE_KEY);
    return USAGE_RANGES.find((range) => range === stored) ?? DEFAULT_RANGE;
  };
  let range = readRange();
  let accountFilter =
    context.globalState.get<string>(ACCOUNT_KEY) ?? ALL_ACCOUNTS;

  const post = (message: HostMessage): void => {
    for (const { webview } of targets) void webview.postMessage(message);
  };

  /**
   * Only on a Mac, and not in a remote window, where the extension runs on
   * another computer than the one in front of the user.
   */
  const keepAwake =
    process.platform === "darwin" && !vscode.env.remoteName
      ? createKeepAwake({
          hasWorkingSession: () => hasWorkingSession(config.claudeDirectory()),
          onChange: (state) => post({ type: "keepAwake", state }),
          log,
        })
      : undefined;

  /**
   * Closing the dashboard turns keep awake off. VS Code does not tell a closed
   * bottom panel from one that shows another tab, so a hidden view is closed.
   */
  const stopKeepAwakeWhenClosed = (): void => {
    if (!panel && !panelView?.visible) keepAwake?.setEnabled(false);
  };

  /** The accounts of cswap, as far as telling the sessions apart goes. */
  const attributionAccounts = () =>
    (poller.getState().list?.accounts ?? []).map(toAttributionAccount);

  const postAccounts = (): void => {
    const state = poller.getState();
    post({
      type: "accounts",
      accounts: buildAccounts(
        state,
        config.readContext(state.polledAtMs),
        config.thresholds(),
        vscode.env.language,
        records &&
          summarizeCosts(records, owners, attributionAccounts(), Date.now()),
      ),
    });
  };

  const postUsage = (): void => {
    if (!records) {
      post({ type: "usage", usage: { status: "loading" } });
      return;
    }
    const accounts = attributionAccounts();
    const options: DashboardAccountOption[] = listAccountFilters(
      accounts,
      records,
      owners,
    ).map(({ value, names }) => ({
      value,
      label:
        value === ALL_ACCOUNTS
          ? vscode.l10n.t("All accounts")
          : value === OTHER_SESSIONS
            ? vscode.l10n.t("Other sessions")
            : names.join(" / "),
    }));
    // A saved choice whose account is gone shows all accounts instead
    const filter = options.some((option) => option.value === accountFilter)
      ? accountFilter
      : ALL_ACCOUNTS;
    post({
      type: "usage",
      usage: {
        status: "ready",
        summary: summarize(
          filterByAccount(records, owners, accounts, filter),
          range,
          Date.now(),
          titles,
        ),
        scannedAtMs,
        accountOptions: options,
        accountFilter: filter,
      },
    });
  };

  /** Reads the logs (only the changed ones) and sends the summary. */
  const scan = async (): Promise<void> => {
    if (scanning) return;
    scanning = true;
    if (!records) postUsage();
    try {
      ({ records, owners, titles } = await scanner.scan());
      scannedAtMs = Date.now();
      postUsage();
      postAccounts();
    } catch (error) {
      const message = toErrorMessage(error);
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
        if (keepAwake) {
          post({ type: "keepAwake", state: keepAwake.getState() });
        }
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
      case "setAccountFilter":
        accountFilter = message.filter;
        void context.globalState.update(ACCOUNT_KEY, accountFilter);
        postUsage();
        break;
      case "setKeepAwake":
        keepAwake?.setEnabled(message.enabled);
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

  const webviewRoot = vscode.Uri.joinPath(
    context.extensionUri,
    "dist",
    "webview",
  );

  /** Fills a webview with the dashboard and connects it to the host. */
  const attach = (
    webview: vscode.Webview,
  ): { target: Target; onShown: () => void; onClosed: () => void } => {
    webview.options = {
      enableScripts: true,
      localResourceRoots: [webviewRoot],
    };
    webview.html = buildDashboardHtml({
      title: vscode.l10n.t("Claude Code Usage"),
      language: vscode.env.language,
      nonce: createNonce(),
      cspSource: webview.cspSource,
      scriptUri: webview
        .asWebviewUri(vscode.Uri.joinPath(webviewRoot, "main.js"))
        .toString(),
      styleUri: webview
        .asWebviewUri(vscode.Uri.joinPath(webviewRoot, "main.css"))
        .toString(),
    });
    webview.onDidReceiveMessage((message: unknown) => {
      if (isWebviewMessage(message)) handleMessage(message);
    });
    const target: Target = { webview };
    targets.add(target);
    return {
      target,
      onShown: () => {
        if (Date.now() - scannedAtMs > RESCAN_AFTER_MS) {
          postAccounts();
          void scan();
        }
      },
      onClosed: () => targets.delete(target),
    };
  };

  const createPanel = (): vscode.WebviewPanel => {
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
    const { onShown, onClosed } = attach(created.webview);
    created.onDidChangeViewState(({ webviewPanel }) => {
      if (webviewPanel.visible) onShown();
    });
    created.onDidDispose(() => {
      panel = undefined;
      onClosed();
      stopKeepAwakeWhenClosed();
    });
    return created;
  };

  /** The view in the bottom panel. VS Code creates it when it is first shown. */
  const viewProvider = vscode.window.registerWebviewViewProvider(
    PANEL_VIEW_ID,
    {
      resolveWebviewView: (view) => {
        panelView = view;
        const { onShown, onClosed } = attach(view.webview);
        view.onDidChangeVisibility(() => {
          if (view.visible) onShown();
          else stopKeepAwakeWhenClosed();
        });
        view.onDidDispose(() => {
          if (panelView === view) panelView = undefined;
          onClosed();
          stopKeepAwakeWhenClosed();
        });
      },
    },
    // The scan and the charts are not redone when the view is hidden
    { webviewOptions: { retainContextWhenHidden: true } },
  );

  return {
    open: () => {
      if (panel) {
        panel.reveal();
        return;
      }
      panel = createPanel();
    },
    showPanel: () => {
      void vscode.commands.executeCommand(`${PANEL_VIEW_ID}.focus`);
    },
    update: () => {
      if (targets.size === 0) return;
      postAccounts();
      // The accounts decide the choices of the account filter
      if (records) postUsage();
    },
    dispose: () => {
      keepAwake?.dispose();
      panel?.dispose();
      viewProvider.dispose();
    },
  };
};
