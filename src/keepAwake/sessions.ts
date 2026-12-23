import { readdir, readFile } from "fs/promises";
import { join } from "path";
import { z } from "zod";

import { tryParseJson } from "@/common/json";

/**
 * Claude Code keeps a file for each running session, `sessions/<pid>.json`,
 * that says whether the session is working. The files are read only, and they
 * are not documented, so a file that is missing or has another shape counts as
 * a session that is not working. This does not import `vscode`.
 */

const sessionSchema = z.object({ pid: z.number(), status: z.string() });

/** The process of a session that is working, from the text of its file. */
export const parseWorkingPid = (text: string): number | undefined => {
  const parsed = sessionSchema.safeParse(tryParseJson(text));
  return parsed.success && parsed.data.status === "busy"
    ? parsed.data.pid
    : undefined;
};

/** A session that crashed leaves its file behind, so its process is checked. */
const isRunning = (pid: number): boolean => {
  try {
    // Signal 0 only checks the process, it does not stop it
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
};

/** Whether any Claude Code session of a Claude folder is working. */
export const hasWorkingSession = async (
  directory: string,
): Promise<boolean> => {
  const folder = join(directory, "sessions");
  const names = await readdir(folder).catch(() => []);
  const working = await Promise.all(
    names
      // The folder also has `.key` files, which are never read
      .filter((name) => /^\d+\.json$/.test(name))
      .map(async (name) => {
        const text = await readFile(join(folder, name), "utf8").catch(() => "");
        const pid = parseWorkingPid(text);
        return pid !== undefined && isRunning(pid);
      }),
  );
  return working.includes(true);
};
