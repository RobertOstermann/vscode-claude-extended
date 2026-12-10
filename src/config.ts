import * as vscode from "vscode";

import { COMMAND_OPEN_SETTINGS } from "@/commands/ids";
import { DEFAULT_EXECUTABLE } from "@/cswap/paths";
import type { ReadContext } from "@/status/reading";
import type { UsageThresholds } from "@/status/thresholds";
import { DEFAULT_CLAUDE_EXECUTABLE } from "@/usage/claudeRefresh";
import { resolveClaudeDirectory } from "@/usage/scanner";

/** The prefix of every setting of this extension. */
export const CONFIG_SECTION = "claude-extended";

/** The full ids of the settings that other code refers to. */
export const SETTING_IDS = {
  executablePath: `${CONFIG_SECTION}.executablePath`,
  pollIntervalSeconds: `${CONFIG_SECTION}.pollIntervalSeconds`,
} as const;

const read = <T>(key: string, fallback: T): T =>
  vscode.workspace.getConfiguration(CONFIG_SECTION).get<T>(key, fallback);

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** Typed access to the settings. Reads on every call, so changes apply live. */
export const config = {
  /** Path to the cswap executable, if it is not on the `PATH`. */
  executablePath: (): string => read("executablePath", DEFAULT_EXECUTABLE),
  /** Path to the Claude Code executable, if it is not on the `PATH`. */
  claudeExecutablePath: (): string =>
    read("claudeExecutablePath", DEFAULT_CLAUDE_EXECUTABLE),
  /** Whether Claude Code is asked to read the usage when ours is old. */
  refreshWithClaude: (): boolean => read("refreshWithClaude", true),
  /** How often to ask cswap for usage, in milliseconds (at least a minute). */
  pollIntervalMs: (): number =>
    clamp(read("pollIntervalSeconds", 120), 60, 3600) * 1000,
  /**
   * The Claude Code folder, with the logs and the usage cache: the setting, or
   * else `CLAUDE_CONFIG_DIR` or `~/.claude`.
   */
  claudeDirectory: (): string =>
    resolveClaudeDirectory(read("claudeDirectory", "")),
  /** Numbers older than this are shown as unknown, in milliseconds. */
  staleAfterMs: (): number =>
    clamp(read("staleAfterMinutes", 30), 1, 1440) * 60_000,
  /** Whether the status bar shows the 7 day usage too. */
  showWeekly: (): boolean => read("showWeekly", true),
  /** Whether high usage colors the status bar. Off by default. */
  highlightUsage: (): boolean => read("highlightUsage", false),
  /** Which side of the status bar the item is on. The default is the right. */
  statusBarAlignment: (): "left" | "right" =>
    read<string>("statusBarAlignment", "right") === "left" ? "left" : "right",
  /**
   * Where the item is placed on its side. A higher number is further to the
   * left.
   */
  statusBarPriority: (): number => {
    const value = read("statusBarPriority", 100);
    return Number.isFinite(value) ? Math.round(value) : 100;
  },
  /** The usage (percent) from which the status bar is highlighted as a warning. */
  warningThreshold: (): number => clamp(read("warningThreshold", 70), 1, 100),
  /** The usage (percent) from which the status bar is highlighted as critical. */
  criticalThreshold: (): number => clamp(read("criticalThreshold", 85), 1, 100),
  /** Both thresholds, as the status bar, tooltip, and dashboard take them. */
  thresholds: (): UsageThresholds => ({
    warning: config.warningThreshold(),
    critical: config.criticalThreshold(),
  }),
  /** What reading an account needs: the time now, and the stale setting. */
  readContext: (polledAtMs: number | undefined): ReadContext => ({
    nowMs: Date.now(),
    polledAtMs,
    staleAfterMs: config.staleAfterMs(),
  }),
};

/** Opens the settings at one setting. */
export const openSetting = async (id: string): Promise<void> => {
  await vscode.commands.executeCommand(COMMAND_OPEN_SETTINGS, id);
};

/** Whether a configuration change affects this extension. */
export const affectsConfig = (
  event: vscode.ConfigurationChangeEvent,
): boolean => event.affectsConfiguration(CONFIG_SECTION);
