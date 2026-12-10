import * as vscode from "vscode";

import { COMMAND_OPEN_DASHBOARD } from "@/commands/ids";
import { formatCost } from "@/common/format";
import { config } from "@/config";
import { isEnterprise } from "@/cswap/accounts";
import type { PollerState } from "@/status/poller";
import { INITIAL_POLLER_STATE } from "@/status/poller";
import {
  formatWindows,
  getUsageLevel,
  hasKnownWindow,
  readActiveAccount,
} from "@/status/reading";
import { buildTooltip } from "@/status/tooltip";
import type { CostSummary } from "@/usage/costs";

/** How often the item is redrawn, so ages and countdowns keep moving. */
const REDRAW_INTERVAL_MS = 60_000;

/** The status bar item that shows the usage of the active account. */
export type StatusBar = {
  /**
   * Draws the item for a new state. `costs` replaces the estimated costs of the
   * tooltip; without it the item keeps the costs it had.
   */
  update: (state: PollerState, costs?: CostSummary) => void;
  /** Draws the item again, for example after a setting changed. */
  redraw: () => void;
  dispose: () => void;
};

/**
 * The text is kept short on purpose: `6% · 18%`, with a dash for a number that
 * is unknown, and just `Claude` when none is known. The account, plan, and
 * reset times are in the tooltip. No background color unless the user turns on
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
    lastTooltip = undefined;
  };

  let lastState = INITIAL_POLLER_STATE;

  let costs: CostSummary | undefined;

  /**
   * The markdown of the tooltip that is set. VS Code closes and opens an open
   * tooltip again when it changes, so the same text is not set twice.
   */
  let lastTooltip: string | undefined;

  const draw = (): void => {
    ensureItem();
    const { item } = current;
    const state = lastState;
    const context = config.readContext(state.polledAtMs);
    const thresholds = config.thresholds();

    const tooltip = buildTooltip(state, context, thresholds, costs);
    if (tooltip.value !== lastTooltip) {
      item.tooltip = tooltip;
      lastTooltip = tooltip.value;
    }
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

    if (isEnterprise(account) && account.usageStatus !== "relogin_required") {
      // No usage limits to show: the cost of today, from the logs
      const today = (costs?.byAccount.get(account.number) ?? costs?.total)
        ?.today;
      item.text =
        today === undefined
          ? `$(pulse) ${vscode.l10n.t("Claude")}`
          : `$(pulse) ${formatCost(today, vscode.env.language)}`;
      return;
    }

    if (account.usageStatus === "api_key") {
      item.text = `$(pulse) ${vscode.l10n.t("API key")}`;
    } else if (
      account.usageStatus === "relogin_required" &&
      reading.source === "none"
    ) {
      item.text = `$(key) ${vscode.l10n.t("Re-login needed")}`;
    } else if (!hasKnownWindow(reading, showWeekly)) {
      // Nothing to show, and the tooltip says why. No reading at all is normal
      // for a seat without limits, so only an old reading gets the history icon.
      item.text = `${reading.source === "none" ? "$(pulse)" : "$(history)"} ${vscode.l10n.t("Claude")}`;
    } else {
      item.text = `$(pulse) ${formatWindows(reading, showWeekly)}`;
    }

    if (config.highlightUsage()) {
      const level = getUsageLevel(reading, showWeekly, thresholds);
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
    update: (state, nextCosts) => {
      lastState = state;
      if (nextCosts) costs = nextCosts;
      draw();
    },
    redraw: draw,
    dispose: () => {
      clearInterval(timer);
      current.item.dispose();
    },
  };
};
