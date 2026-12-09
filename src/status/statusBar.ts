import * as vscode from "vscode";

import { COMMAND_OPEN_DASHBOARD } from "@/commands/ids";
import { config } from "@/config";
import type { PollerState } from "@/status/poller";
import {
  formatWindows,
  getUsageLevel,
  readActiveAccount,
} from "@/status/reading";
import { buildTooltip } from "@/status/tooltip";
import type { CostSummary } from "@/usage/costs";

/** How often the item is redrawn, so ages and countdowns keep moving. */
const REDRAW_INTERVAL_MS = 60_000;

/** The status bar item that shows the usage of the active account. */
export type StatusBar = {
  /** Draws the item for a new state. */
  update: (state: PollerState) => void;
  /** Sets the estimated costs for the tooltip, and draws the item again. */
  setCosts: (costs: CostSummary | undefined) => void;
  /** Draws the item again, for example after a setting changed. */
  redraw: () => void;
  dispose: () => void;
};

/**
 * The text is kept short on purpose: `6% · 18%`. The account, plan, and reset
 * times are in the tooltip. No background color unless the user turns on
 * `highlightUsage`. It sits on the right by default; see `statusBarAlignment`
 * and `statusBarPriority`.
 */
export const createStatusBar = (): StatusBar => {
  // The side and priority of an item cannot change, so a new item is made when
  // the settings change (see `ensureItem`).
  const createItem = (): {
    item: vscode.StatusBarItem;
    alignment: "left" | "right";
    priority: number;
  } => {
    const alignment = config.statusBarAlignment();
    const priority = config.statusBarPriority();
    const created = vscode.window.createStatusBarItem(
      "claude-extended.usage",
      alignment === "left"
        ? vscode.StatusBarAlignment.Left
        : vscode.StatusBarAlignment.Right,
      priority,
    );
    created.name = vscode.l10n.t("Claude Code Usage");
    created.command = COMMAND_OPEN_DASHBOARD;
    created.show();
    return { item: created, alignment, priority };
  };

  let current = createItem();
  let item = current.item;

  /** Makes a new item when the side or the priority setting changed. */
  const ensureItem = (): void => {
    if (
      current.alignment === config.statusBarAlignment() &&
      current.priority === config.statusBarPriority()
    ) {
      return;
    }
    current.item.dispose();
    current = createItem();
    item = current.item;
  };

  let lastState: PollerState = {
    phase: "loading",
    list: undefined,
    polledAtMs: undefined,
    error: undefined,
    nextRunAtMs: undefined,
    refreshing: false,
  };

  let costs: CostSummary | undefined;

  const draw = (): void => {
    ensureItem();
    const state = lastState;
    const nowMs = Date.now();
    const context = {
      nowMs,
      polledAtMs: state.polledAtMs,
      staleAfterMs: config.staleAfterMs(),
    };

    item.tooltip = buildTooltip(
      state,
      context,
      {
        warning: config.warningThreshold(),
        critical: config.criticalThreshold(),
      },
      costs,
    );
    item.backgroundColor = undefined;

    const active = state.list && readActiveAccount(state.list, context);
    if (!active) {
      if (state.phase === "loading") {
        item.text = `$(sync~spin) ${vscode.l10n.t("Claude")}`;
      } else if (state.error?.kind === "not-installed") {
        item.text = `$(warning) ${vscode.l10n.t("cswap not found")}`;
      } else if (state.error?.kind === "no-accounts") {
        item.text = `$(account) ${vscode.l10n.t("No accounts")}`;
      } else {
        item.text = `$(warning) ${vscode.l10n.t("Claude: error")}`;
      }
      return;
    }

    const { account, reading } = active;
    const showWeekly = config.showWeekly();

    if (account.usageStatus === "api_key") {
      item.text = `$(pulse) ${vscode.l10n.t("API key")}`;
    } else if (
      account.usageStatus === "relogin_required" &&
      reading.source === "none"
    ) {
      item.text = `$(key) ${vscode.l10n.t("Re-login needed")}`;
    } else if (reading.source === "none") {
      item.text = `$(pulse) ${vscode.l10n.t("Claude")}: --`;
    } else {
      item.text = `$(pulse) ${formatWindows(reading, showWeekly)}`;
    }

    if (config.highlightUsage()) {
      const level = getUsageLevel(reading, showWeekly, {
        warning: config.warningThreshold(),
        critical: config.criticalThreshold(),
      });
      if (level === "critical") {
        item.backgroundColor = new vscode.ThemeColor(
          "statusBarItem.errorBackground",
        );
      } else if (level === "warning") {
        item.backgroundColor = new vscode.ThemeColor(
          "statusBarItem.warningBackground",
        );
      }
    }
  };

  const timer = setInterval(draw, REDRAW_INTERVAL_MS);

  return {
    update: (state) => {
      lastState = state;
      draw();
    },
    setCosts: (next) => {
      costs = next;
      draw();
    },
    redraw: draw,
    dispose: () => {
      clearInterval(timer);
      current.item.dispose();
    },
  };
};
