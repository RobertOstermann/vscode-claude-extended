import { createReadStream } from "fs";
import { readdir, stat } from "fs/promises";
import { homedir } from "os";
import { join } from "path";
import { createInterface } from "readline";

import { toErrorMessage } from "@/common/errors";
import {
  dedupeRecords,
  parseLogLine,
  parseSessionOwner,
  parseSessionTitle,
  pickTitles,
} from "@/usage/parse";
import type { SessionOwner, SessionTitle, UsageRecord } from "@/usage/types";

/**
 * Reads the usage that Claude Code logs on this computer, in
 * `~/.claude/projects/<project>/<session>.jsonl`. The files are only read,
 * never changed, and nothing is sent anywhere. This does not import `vscode`.
 */

/** The folder with the logs: the setting, `CLAUDE_CONFIG_DIR`, or `~/.claude`. */
export const resolveClaudeDirectory = (
  setting: string | undefined,
  env: NodeJS.ProcessEnv = process.env,
  home: string = homedir(),
): string => {
  const configured = setting?.trim();
  if (configured) {
    return configured.startsWith("~")
      ? join(home, configured.slice(1))
      : configured;
  }
  return env.CLAUDE_CONFIG_DIR?.trim() || join(home, ".claude");
};

type FileContents = {
  records: UsageRecord[];
  owners: SessionOwner[];
  titles: SessionTitle[];
};

type CachedFile = FileContents & { mtimeMs: number; size: number };

/** What a scan found. */
export type ScanResult = {
  /** All requests without duplicates, across every log. */
  records: UsageRecord[];
  /** Who each session ran as, by session id. */
  owners: Map<string, SessionOwner>;
  /** What each session is called, by session id. */
  titles: Map<string, string>;
};

/** How many files are read at the same time. */
const CONCURRENCY = 8;

/**
 * Every `.jsonl` file below a folder. Subagents log in a folder of their
 * session.
 */
const findLogs = async (directory: string): Promise<string[]> => {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch {
    return [];
  }
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) return findLogs(path);
      return entry.isFile() && entry.name.endsWith(".jsonl") ? [path] : [];
    }),
  );
  return nested.flat();
};

const listLogFiles = async (
  projectsDirectory: string,
): Promise<{ path: string; project: string }[]> => {
  let projectNames: string[];
  try {
    projectNames = await readdir(projectsDirectory);
  } catch {
    return [];
  }
  const perProject = await Promise.all(
    projectNames.map(async (project) =>
      (await findLogs(join(projectsDirectory, project))).map((path) => ({
        path,
        project,
      })),
    ),
  );
  return perProject.flat();
};

const readFile = async (
  path: string,
  project: string,
): Promise<FileContents> => {
  const records: UsageRecord[] = [];
  const owners: SessionOwner[] = [];
  const titles: SessionTitle[] = [];
  const lines = createInterface({
    input: createReadStream(path, { encoding: "utf8" }),
    crlfDelay: Infinity,
  });
  for await (const line of lines) {
    const record = parseLogLine(line, project);
    if (record) {
      records.push(record);
      continue;
    }
    const owner = parseSessionOwner(line);
    if (owner) {
      owners.push(owner);
      continue;
    }
    const title = parseSessionTitle(line);
    if (title) titles.push(title);
  }
  // A title is written again and again: keep one for each session
  return {
    records: dedupeRecords(records),
    owners,
    titles: [...pickTitles(titles).values()],
  };
};

/** Reads the logs, and only reads again the files that changed. */
export type UsageScanner = {
  scan: () => Promise<ScanResult>;
};

export const createUsageScanner = (options: {
  getDirectory: () => string;
  log?: (message: string) => void;
}): UsageScanner => {
  const cache = new Map<string, CachedFile>();
  let running: Promise<ScanResult> | undefined;

  const run = async (): Promise<ScanResult> => {
    const startedAt = Date.now();
    const files = await listLogFiles(join(options.getDirectory(), "projects"));
    const seen = new Set<string>();
    let readCount = 0;

    const queue = [...files];
    const worker = async (): Promise<void> => {
      for (let file = queue.shift(); file; file = queue.shift()) {
        seen.add(file.path);
        try {
          const info = await stat(file.path);
          const cached = cache.get(file.path);
          if (
            cached &&
            cached.mtimeMs === info.mtimeMs &&
            cached.size === info.size
          ) {
            continue;
          }
          cache.set(file.path, {
            mtimeMs: info.mtimeMs,
            size: info.size,
            ...(await readFile(file.path, file.project)),
          });
          readCount += 1;
        } catch (error) {
          options.log?.(
            `Could not read ${file.path}: ${toErrorMessage(error)}`,
          );
        }
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));

    for (const path of cache.keys()) {
      if (!seen.has(path)) cache.delete(path);
    }
    const records = dedupeRecords(
      [...cache.values()].flatMap((file) => file.records),
    );
    const owners = new Map(
      [...cache.values()]
        .flatMap((file) => file.owners)
        .map((owner) => [owner.sessionId, owner]),
    );
    const titles = new Map(
      [...pickTitles([...cache.values()].flatMap((file) => file.titles))].map(
        ([sessionId, { title }]) => [sessionId, title],
      ),
    );
    options.log?.(
      `Read ${readCount} of ${files.length} usage logs in ${Date.now() - startedAt} ms (${records.length} requests).`,
    );
    return { records, owners, titles };
  };

  return {
    // Calls that overlap share one scan
    scan: () => {
      running ??= run().finally(() => {
        running = undefined;
      });
      return running;
    },
  };
};
