import { execFile } from "child_process";
import { homedir } from "os";
import { join } from "path";

import { commonBinDirectories } from "@/cswap/paths";

/**
 * Finds a tool that can install cswap. The package name and the arguments are
 * fixed here and never come from a setting, so the only thing that can run is
 * `uv tool install claude-swap` or `pipx install claude-swap`.
 */

/** The PyPI package that provides the `cswap` command. */
export const CSWAP_PACKAGE = "claude-swap";

/** Where to read about installing cswap and the tools that install it. */
export const CSWAP_HOME_URL = "https://github.com/realiti4/claude-swap";
export const UV_INSTALL_URL =
  "https://docs.astral.sh/uv/getting-started/installation/";

/** A tool that can install cswap. */
export type Installer = {
  name: "uv" | "pipx";
  /** What to run: a path or a name on the `PATH`. */
  executable: string;
  /** The arguments that install cswap. */
  args: string[];
};

const INSTALL_ARGS: Record<Installer["name"], string[]> = {
  uv: ["tool", "install", CSWAP_PACKAGE],
  pipx: ["install", CSWAP_PACKAGE],
};

/** The order matters: uv is what the cswap README suggests first. */
const INSTALLER_NAMES: Installer["name"][] = ["uv", "pipx"];

/** Where the tools usually are, for when the `PATH` does not have them. */
const candidates = (name: string): string[] => [
  name,
  ...[
    ...commonBinDirectories(),
    // The standalone uv installer used to put it here
    join(homedir(), ".cargo", "bin"),
  ].map((directory) => join(directory, name)),
];

/** Whether running `<executable> --version` works. */
const works = (executable: string): Promise<boolean> =>
  new Promise((resolve) => {
    execFile(
      executable,
      ["--version"],
      { timeout: 10_000, windowsHide: true },
      (error) => resolve(!error),
    );
  });

/**
 * The command a tool installs cswap with, for example `pipx install
 * claude-swap`.
 */
export const getInstallCommandText = (name: Installer["name"]): string =>
  [name, ...INSTALL_ARGS[name]].join(" ");

/** The text of the command, for showing it to the user before it runs. */
export const describeInstallCommand = (installer: Installer): string =>
  [installer.name, ...installer.args].join(" ");

/** Finds the first tool that works, or undefined if there is none. */
export const findInstaller = async (): Promise<Installer | undefined> => {
  for (const name of INSTALLER_NAMES) {
    for (const executable of candidates(name)) {
      if (await works(executable)) {
        return { name, executable, args: INSTALL_ARGS[name] };
      }
    }
  }
  return undefined;
};
