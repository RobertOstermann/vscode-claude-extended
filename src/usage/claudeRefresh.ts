import type { ExecFileOptions } from "child_process";
import { execFile } from "child_process";
import { homedir } from "os";
import { join } from "path";
import { z } from "zod";

import { toErrorMessage } from "@/common/errors";
import { tryParseJson } from "@/common/json";
import { parseTime } from "@/common/time";
import { getActiveAccount } from "@/cswap/accounts";
import { commonBinDirectories } from "@/cswap/paths";
import type { CswapList } from "@/cswap/types";
import { readAccount, STALE_MARKER_MS } from "@/status/reading";
import type { ClaudeUsageCache } from "@/usage/claudeCache";

/**
 * Asks Claude Code to read the usage again when the reading we have is old, by
 * running its `/usage` command without a window. Claude Code makes the request
 * and saves the answer in its own files; the extension reads them afterwards.
 * No model is called, so it costs nothing. This does not import `vscode`.
 */

/** The command name used when the executable setting is left at its default. */
export const DEFAULT_CLAUDE_EXECUTABLE = "claude";

const TIMEOUT_MS = 20_000;

const ARGS = [
  "-p",
  "/usage",
  "--output-format",
  "json",
  "--no-session-persistence",
  // Only the usage is wanted: no hooks and no MCP servers of the user
  "--strict-mcp-config",
  "--settings",
  '{"disableAllHooks":true}',
];

const resultSchema = z.object({
  num_turns: z.number(),
  total_cost_usd: z.number(),
});

/** Whether the reading of the signed-in account is old enough to ask again. */
export const needsRefresh = (
  list: CswapList | undefined,
  caches: ClaudeUsageCache[],
  nowMs: number,
): boolean => {
  const hasReset = (resetsAt: string | null | undefined): boolean => {
    const resetsAtMs = parseTime(resetsAt);
    return resetsAtMs !== undefined && resetsAtMs <= nowMs;
  };
  // Claude Code has just read it, even if there was nothing to show
  const justRead = caches.some(
    ({ account, fetchedAt, data }) =>
      account &&
      nowMs - fetchedAt < STALE_MARKER_MS &&
      !hasReset(data.five_hour?.resets_at) &&
      !hasReset(data.seven_day?.resets_at),
  );
  if (justRead) return false;
  const active = list && getActiveAccount(list);
  if (!active) return true;
  // An API key has no usage limits
  if (active.usageStatus === "api_key") return false;
  const reading = readAccount(active, {
    nowMs,
    polledAtMs: nowMs,
    staleAfterMs: Number.POSITIVE_INFINITY,
  });
  return (
    reading.fetchedAtMs === undefined ||
    nowMs - reading.fetchedAtMs >= STALE_MARKER_MS ||
    reading.fiveHour.unknownReason === "reset" ||
    reading.sevenDay.unknownReason === "reset"
  );
};

/** Runs a program without a shell, and gives its output. */
export type RunClaude = (
  executable: string,
  args: string[],
  options: ExecFileOptions,
) => Promise<string>;

const runFile: RunClaude = (executable, args, options) =>
  new Promise((resolve, reject) => {
    const child = execFile(
      executable,
      args,
      { ...options, encoding: "utf8" },
      (error, stdout) => (error ? reject(error) : resolve(String(stdout))),
    );
    // Without this, Claude Code waits a moment for input
    child.stdin?.end();
  });

const isMissing = (error: unknown): boolean =>
  (error as NodeJS.ErrnoException).code === "ENOENT";

/** Options for the refresher. */
export type ClaudeRefresherOptions = {
  isEnabled: () => boolean;
  /** Reads the configured executable, so setting changes apply right away. */
  getExecutable: () => string;
  /** The Claude Code folder in use. */
  getDirectory: () => string;
  log?: (message: string) => void;
  run?: RunClaude;
  now?: () => number;
};

/** The refresher. */
export type ClaudeRefresher = {
  /**
   * Asks Claude Code for the usage when the reading is old. True when it did,
   * so its files are worth reading again. It never fails.
   */
  refresh: (
    list: CswapList | undefined,
    caches: ClaudeUsageCache[],
  ) => Promise<boolean>;
};

/**
 * Creates the refresher. It asks at most once in ten minutes for an account,
 * and stops for good if `/usage` ever reaches a model, which a Claude Code that
 * does not know the command might do.
 */
export const createClaudeRefresher = (
  options: ClaudeRefresherOptions,
): ClaudeRefresher => {
  const run = options.run ?? runFile;
  const now = options.now ?? Date.now;
  let lastAttempt: { account: string | undefined; atMs: number } | undefined;
  let unsupported = false;

  const execute = async (): Promise<string> => {
    const home = homedir();
    const directory = options.getDirectory();
    const runOptions: ExecFileOptions = {
      cwd: home,
      timeout: TIMEOUT_MS,
      windowsHide: true,
      // Setting it for the default folder would move `.claude.json`
      env:
        directory === join(home, ".claude")
          ? process.env
          : { ...process.env, CLAUDE_CONFIG_DIR: directory },
    };
    const configured =
      options.getExecutable().trim() || DEFAULT_CLAUDE_EXECUTABLE;
    const candidates = [configured];
    if (configured === DEFAULT_CLAUDE_EXECUTABLE) {
      candidates.push(
        ...[join(home, ".claude", "local"), ...commonBinDirectories(home)].map(
          (folder) => join(folder, DEFAULT_CLAUDE_EXECUTABLE),
        ),
      );
    }
    let missing: unknown;
    for (const candidate of candidates) {
      try {
        return await run(candidate, ARGS, runOptions);
      } catch (error) {
        if (!isMissing(error)) throw error;
        missing = error;
      }
    }
    throw missing;
  };

  return {
    refresh: async (list, caches) => {
      if (unsupported || !options.isEnabled()) return false;
      const nowMs = now();
      if (!needsRefresh(list, caches, nowMs)) return false;
      const account = list && getActiveAccount(list)?.email;
      if (
        lastAttempt &&
        lastAttempt.account === account &&
        nowMs - lastAttempt.atMs < STALE_MARKER_MS
      ) {
        return false;
      }
      lastAttempt = { account, atMs: nowMs };
      try {
        const result = resultSchema.safeParse(tryParseJson(await execute()));
        if (
          !result.success ||
          result.data.num_turns > 0 ||
          result.data.total_cost_usd > 0
        ) {
          unsupported = true;
          options.log?.(
            "Claude Code did not answer /usage as expected. Not asking it again.",
          );
          return false;
        }
        options.log?.("Asked Claude Code to read the usage again.");
        return true;
      } catch (error) {
        options.log?.(`Could not run Claude Code: ${toErrorMessage(error)}`);
        return false;
      }
    },
  };
};
