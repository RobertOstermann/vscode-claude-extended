import { execFile } from "child_process";
import { homedir } from "os";
import { join } from "path";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createCswapClient } from "@/cswap/client";
import { CswapError } from "@/cswap/errors";
import { readFixture } from "~/helpers";

vi.mock("child_process", () => ({ execFile: vi.fn() }));

type Result =
  | { stdout: string; stderr?: string }
  | { error: Record<string, unknown>; stdout?: string; stderr?: string };

const localBin = join(homedir(), ".local", "bin", "cswap");

/** Makes `execFile` answer by the program that is run. */
const answerWith = (answers: Record<string, Result>) => {
  vi.mocked(execFile).mockImplementation(((
    file: string,
    _args: string[],
    _options: unknown,
    callback: (error: unknown, stdout: string, stderr: string) => void,
  ) => {
    const answer = answers[file] ?? { error: { code: "ENOENT" } };
    if ("error" in answer) {
      callback(
        Object.assign(new Error("failed"), answer.error),
        answer.stdout ?? "",
        answer.stderr ?? "",
      );
    } else {
      callback(null, answer.stdout, answer.stderr ?? "");
    }
  }) as never);
};

const callsTo = (file: string) =>
  vi.mocked(execFile).mock.calls.filter((call) => call[0] === file);

const failureOf = async (promise: Promise<unknown>): Promise<CswapError> => {
  try {
    await promise;
  } catch (error) {
    if (error instanceof CswapError) return error;
    throw error;
  }
  throw new Error("Expected a failure");
};

beforeEach(() => {
  vi.mocked(execFile).mockReset();
});

describe("list", () => {
  it("runs `list --json` without a shell and parses the output", async () => {
    answerWith({ cswap: { stdout: readFixture("list-ok.json") } });
    const client = createCswapClient({ getExecutable: () => "cswap" });

    const list = await client.list();

    expect(list.accounts).toHaveLength(2);
    const [file, args, options] = vi.mocked(execFile).mock.calls[0]!;
    expect(file).toBe("cswap");
    expect(args).toEqual(["list", "--json"]);
    expect(options).toMatchObject({ timeout: 20_000, windowsHide: true });
    expect(options).not.toHaveProperty("shell");
  });

  it("uses the configured executable", async () => {
    answerWith({ "/opt/tools/cswap": { stdout: readFixture("list-ok.json") } });
    const client = createCswapClient({
      getExecutable: () => "/opt/tools/cswap",
    });
    await client.list();
    expect(client.resolveExecutable()).toBe("/opt/tools/cswap");
  });

  it("maps a missing program to not-installed", async () => {
    answerWith({});
    const client = createCswapClient({ getExecutable: () => "/nowhere/cswap" });
    expect((await failureOf(client.list())).kind).toBe("not-installed");
  });

  it("maps a killed program to timeout", async () => {
    answerWith({ cswap: { error: { killed: true } } });
    const client = createCswapClient({ getExecutable: () => "cswap" });
    expect((await failureOf(client.list())).kind).toBe("timeout");
  });

  it("maps too much output to bad-output", async () => {
    answerWith({
      cswap: { error: { code: "ERR_CHILD_PROCESS_STDIO_MAXBUFFER" } },
    });
    const client = createCswapClient({ getExecutable: () => "cswap" });
    expect((await failureOf(client.list())).kind).toBe("bad-output");
  });

  it("uses cswap's own message when it fails with an error envelope", async () => {
    answerWith({
      cswap: {
        error: { code: 1 },
        stdout: readFixture("synthetic-error.json"),
      },
    });
    const client = createCswapClient({ getExecutable: () => "cswap" });
    const error = await failureOf(client.list());
    expect(error.kind).toBe("failed");
    expect(error.message).toBe("Something went wrong");
  });

  it("falls back to stderr when there is no envelope", async () => {
    answerWith({ cswap: { error: { code: 2 }, stderr: "boom\n" } });
    const client = createCswapClient({ getExecutable: () => "cswap" });
    expect((await failureOf(client.list())).message).toBe("boom");
  });

  it("reports no-accounts for an empty list", async () => {
    answerWith({ cswap: { stdout: readFixture("synthetic-empty.json") } });
    const client = createCswapClient({ getExecutable: () => "cswap" });
    expect((await failureOf(client.list())).kind).toBe("no-accounts");
  });
});

describe("the fallback locations", () => {
  it("tries ~/.local/bin when the default name is not on the PATH, and remembers it", async () => {
    answerWith({ [localBin]: { stdout: readFixture("list-ok.json") } });
    const client = createCswapClient({ getExecutable: () => "cswap" });

    await client.list();
    expect(client.resolveExecutable()).toBe(localBin);

    vi.mocked(execFile).mockClear();
    await client.list();
    expect(callsTo("cswap")).toHaveLength(0);
    expect(callsTo(localBin)).toHaveLength(1);
  });

  it("does not second-guess a path that was set", async () => {
    answerWith({ [localBin]: { stdout: readFixture("list-ok.json") } });
    const client = createCswapClient({ getExecutable: () => "/custom/cswap" });
    expect((await failureOf(client.list())).kind).toBe("not-installed");
    expect(callsTo(localBin)).toHaveLength(0);
  });

  it("stops at a fallback that exists but fails", async () => {
    answerWith({ [localBin]: { error: { killed: true } } });
    const client = createCswapClient({ getExecutable: () => "cswap" });
    expect((await failureOf(client.list())).kind).toBe("timeout");
  });
});

describe("switchTo", () => {
  it("runs `switch <number>`", async () => {
    answerWith({ cswap: { stdout: "" } });
    const client = createCswapClient({ getExecutable: () => "cswap" });
    await client.switchTo(2);
    expect(vi.mocked(execFile).mock.calls[0]?.[1]).toEqual(["switch", "2"]);
  });

  it("passes an email as one argument, not through a shell", async () => {
    answerWith({ cswap: { stdout: "" } });
    const client = createCswapClient({ getExecutable: () => "cswap" });
    await client.switchTo("a b; rm -rf /");
    expect(vi.mocked(execFile).mock.calls[0]?.[1]).toEqual([
      "switch",
      "a b; rm -rf /",
    ]);
  });
});

describe("logging", () => {
  it("logs the command and the result, but not the output", async () => {
    answerWith({ cswap: { stdout: readFixture("list-ok.json") } });
    const log = vi.fn();
    const client = createCswapClient({ getExecutable: () => "cswap", log });
    await client.list();
    expect(log).toHaveBeenCalledWith(
      expect.stringMatching(/^cswap list finished in \d+ms/),
    );
    expect(log.mock.calls.join("\n")).not.toContain("@");
  });

  it("warns once about a schema version it does not know", async () => {
    const newer = JSON.stringify({
      ...JSON.parse(readFixture("list-ok.json")),
      schemaVersion: 99,
    });
    answerWith({ cswap: { stdout: newer } });
    const log = vi.fn();
    const client = createCswapClient({ getExecutable: () => "cswap", log });
    await client.list();
    await client.list();
    const warnings = log.mock.calls.filter(([line]) =>
      String(line).includes("schema version 99"),
    );
    expect(warnings).toHaveLength(1);
  });

  it("does not warn about the known schema version", async () => {
    answerWith({ cswap: { stdout: readFixture("list-ok.json") } });
    const log = vi.fn();
    const client = createCswapClient({ getExecutable: () => "cswap", log });
    await client.list();
    expect(log.mock.calls.join("\n")).not.toContain("schema version");
  });
});
