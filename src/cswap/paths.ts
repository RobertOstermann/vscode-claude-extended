import { homedir } from "os";
import { join } from "path";

/** The command name used when the executable setting is left at its default. */
export const DEFAULT_EXECUTABLE = "cswap";

/**
 * Folders that tools such as cswap, uv, and pipx are commonly installed in (`uv
 * tool` and `pipx` use `~/.local/bin`). An editor started from a launcher may
 * not have the shell's `PATH`, so these are tried when a name is not found.
 */
export const commonBinDirectories = (home: string = homedir()): string[] => [
  join(home, ".local", "bin"),
  "/opt/homebrew/bin",
  "/usr/local/bin",
];
