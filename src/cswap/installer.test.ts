import { execFile } from "child_process";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  describeInstallCommand,
  findInstaller,
  getInstallCommandText,
} from "@/cswap/installer";

vi.mock("child_process", () => ({ execFile: vi.fn() }));

/** Makes `<program> --version` work only for the programs listed. */
const available = (...programs: string[]) => {
  vi.mocked(execFile).mockImplementation(((
    file: string,
    _args: string[],
    _options: unknown,
    callback: (error: Error | null) => void,
  ) => {
    callback(programs.includes(file) ? null : new Error("not found"));
  }) as never);
};

beforeEach(() => {
  vi.mocked(execFile).mockReset();
});

describe("findInstaller", () => {
  it("prefers uv", async () => {
    available("uv", "pipx");
    const installer = await findInstaller();
    expect(installer).toEqual({
      name: "uv",
      executable: "uv",
      args: ["tool", "install", "claude-swap"],
    });
  });

  it("uses pipx when there is no uv", async () => {
    available("pipx");
    const installer = await findInstaller();
    expect(installer).toEqual({
      name: "pipx",
      executable: "pipx",
      args: ["install", "claude-swap"],
    });
  });

  it("finds a tool outside the PATH", async () => {
    available("/opt/homebrew/bin/uv");
    expect((await findInstaller())?.executable).toBe("/opt/homebrew/bin/uv");
  });

  it("returns nothing when there is no tool", async () => {
    available();
    expect(await findInstaller()).toBeUndefined();
  });

  it("only ever asks the tool for its version while looking", async () => {
    available();
    await findInstaller();
    for (const call of vi.mocked(execFile).mock.calls) {
      expect(call[1]).toEqual(["--version"]);
    }
  });
});

describe("describeInstallCommand", () => {
  it("shows the command that will run", () => {
    expect(
      describeInstallCommand({
        name: "uv",
        executable: "/x/uv",
        args: ["tool", "install", "claude-swap"],
      }),
    ).toBe("uv tool install claude-swap");
  });
});

describe("getInstallCommandText", () => {
  it("gives the command of each tool", () => {
    expect(getInstallCommandText("uv")).toBe("uv tool install claude-swap");
    expect(getInstallCommandText("pipx")).toBe("pipx install claude-swap");
  });
});
