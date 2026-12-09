import type { ExecFileException } from "child_process";
import { execFile } from "child_process";
import { join } from "path";

import { tryParseJson } from "@/common/json";
import { CswapError } from "@/cswap/errors";
import { commonBinDirectories, DEFAULT_EXECUTABLE } from "@/cswap/paths";
import { errorEnvelopeSchema, listSchema } from "@/cswap/schema";
import type { CswapList } from "@/cswap/types";
import { SUPPORTED_SCHEMA_VERSION } from "@/cswap/types";

const DEFAULT_TIMEOUT_MS = 20_000;
const MAX_BUFFER_BYTES = 10 * 1024 * 1024;

/** Where else to look when the default name is not on the `PATH`. */
const fallbackExecutables = (): string[] =>
  commonBinDirectories().map((directory) =>
    join(directory, DEFAULT_EXECUTABLE),
  );

type RunResult = { stdout: string; stderr: string };

/** Runs a program without a shell, and maps failures to `CswapError`. */
const run = (
  executable: string,
  args: string[],
  timeoutMs: number,
): Promise<RunResult> =>
  new Promise((resolve, reject) => {
    execFile(
      executable,
      args,
      {
        timeout: timeoutMs,
        maxBuffer: MAX_BUFFER_BYTES,
        windowsHide: true,
        encoding: "utf8",
      },
      (error, stdout, stderr) => {
        if (!error) {
          resolve({ stdout, stderr });
          return;
        }
        reject(toCswapError(error, executable, stdout, stderr));
      },
    );
  });

/** Pulls the message out of cswap's `{ "error": { ... } }` output, if any. */
const readErrorEnvelope = (stdout: string): string | undefined => {
  const json = extractJson(stdout);
  if (json === undefined) return undefined;
  const parsed = errorEnvelopeSchema.safeParse(json);
  return parsed.success ? parsed.data.error.message : undefined;
};

const toCswapError = (
  error: ExecFileException,
  executable: string,
  stdout: string,
  stderr: string,
): CswapError => {
  if (error.code === "ENOENT") {
    return new CswapError(
      "not-installed",
      `Could not find "${executable}". Is cswap installed?`,
      { cause: error },
    );
  }
  if (error.killed) {
    return new CswapError(
      "timeout",
      `"${executable}" took too long to answer.`,
      {
        cause: error,
      },
    );
  }
  if (error.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER") {
    return new CswapError("bad-output", "cswap printed too much output.", {
      cause: error,
    });
  }
  const message =
    readErrorEnvelope(stdout) ?? (stderr.trim() || error.message).slice(0, 500);
  return new CswapError("failed", message, { cause: error });
};

/**
 * Finds the JSON object in the output. cswap can print notices around it (for
 * example an update message), so parse from the first `{` to the last `}`.
 */
const extractJson = (output: string): unknown => {
  const start = output.indexOf("{");
  const end = output.lastIndexOf("}");
  if (start === -1 || end < start) return undefined;
  return tryParseJson(output.slice(start, end + 1));
};

/** Parses the output of `cswap list --json`. */
export const parseList = (output: string): CswapList => {
  const json = extractJson(output);
  if (json === undefined) {
    throw new CswapError("bad-output", "cswap did not print valid JSON.");
  }

  const errorMessage = readErrorEnvelope(output);
  if (errorMessage) throw new CswapError("failed", errorMessage);

  const parsed = listSchema.safeParse(json);
  if (!parsed.success) {
    throw new CswapError(
      "bad-output",
      `cswap printed an unexpected format: ${parsed.error.issues
        .slice(0, 3)
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join("; ")}`,
      { cause: parsed.error },
    );
  }
  if (parsed.data.accounts.length === 0) {
    throw new CswapError("no-accounts", "cswap has no accounts yet.");
  }
  return parsed.data;
};

/** Options for the client. */
export type CswapClientOptions = {
  /** Reads the configured executable, so setting changes apply right away. */
  getExecutable: () => string;
  /** How long to wait for cswap to answer. Defaults to 20 seconds. */
  timeoutMs?: number;
  /** Receives one line per call. Lines never contain emails or tokens. */
  log?: (message: string) => void;
};

/** A client that runs the cswap command line tool. */
export type CswapClient = {
  /** Lists the accounts with their usage (`cswap list --json`). */
  list: () => Promise<CswapList>;
  /** Switches the active account, by number or email. */
  switchTo: (account: number | string) => Promise<void>;
  /** The executable that last worked, or the configured one. */
  resolveExecutable: () => string;
};

/**
 * Creates the client. Everything goes through `execFile` (no shell) with a
 * timeout. The client never talks to the Anthropic API itself: cswap owns that,
 * including its rate limit handling.
 */
export const createCswapClient = (options: CswapClientOptions): CswapClient => {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let working: string | undefined;
  let warnedAboutSchema = false;

  /** Logs once when cswap speaks another version than we know. */
  const checkSchema = (list: CswapList): CswapList => {
    if (!warnedAboutSchema && list.schemaVersion !== SUPPORTED_SCHEMA_VERSION) {
      warnedAboutSchema = true;
      options.log?.(
        `cswap uses schema version ${list.schemaVersion}, expected ${SUPPORTED_SCHEMA_VERSION}. Trying anyway.`,
      );
    }
    return list;
  };

  /** The executable setting, or the default name when it is empty. */
  const configuredExecutable = (): string =>
    options.getExecutable().trim() || DEFAULT_EXECUTABLE;

  const resolveExecutable = (): string => working ?? configuredExecutable();

  /** Runs cswap, trying the usual install locations if the name is not found. */
  const runCswap = async (args: string[]): Promise<RunResult> => {
    const startedAt = Date.now();
    try {
      const result = await runWithFallbacks(args);
      options.log?.(
        `cswap ${args[0]} finished in ${Date.now() - startedAt}ms (${resolveExecutable()}).`,
      );
      return result;
    } catch (error) {
      const kind = error instanceof CswapError ? error.kind : "unexpected";
      options.log?.(
        `cswap ${args[0]} failed after ${Date.now() - startedAt}ms (${kind}).`,
      );
      throw error;
    }
  };

  const runWithFallbacks = async (args: string[]): Promise<RunResult> => {
    const configured = configuredExecutable();
    const first = working ?? configured;
    try {
      const result = await run(first, args, timeoutMs);
      working = first;
      return result;
    } catch (error) {
      working = undefined;
      const canFallBack =
        error instanceof CswapError &&
        error.kind === "not-installed" &&
        configured === DEFAULT_EXECUTABLE;
      if (!canFallBack) throw error;

      for (const candidate of fallbackExecutables()) {
        try {
          const result = await run(candidate, args, timeoutMs);
          working = candidate;
          return result;
        } catch (fallbackError) {
          const isMissing =
            fallbackError instanceof CswapError &&
            fallbackError.kind === "not-installed";
          if (!isMissing) throw fallbackError;
        }
      }
      throw error;
    }
  };

  return {
    list: async () =>
      checkSchema(parseList((await runCswap(["list", "--json"])).stdout)),
    switchTo: async (account) => {
      await runCswap(["switch", String(account)]);
    },
    resolveExecutable,
  };
};
