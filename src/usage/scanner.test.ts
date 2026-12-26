import { mkdir, mkdtemp, rm, utimes, writeFile } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createUsageScanner, resolveClaudeDirectory } from "@/usage/scanner";

const request = (id: string, output: number, sessionId = "s1"): string =>
  JSON.stringify({
    sessionId,
    requestId: `req_${id}`,
    timestamp: "2026-12-09T15:00:00.000Z",
    cwd: "/work/app",
    message: {
      id: `msg_${id}`,
      model: "claude-opus-5-5",
      usage: { input_tokens: 1, output_tokens: output },
    },
  });

describe("resolveClaudeDirectory", () => {
  it("prefers the setting, then CLAUDE_CONFIG_DIR, then ~/.claude", () => {
    expect(resolveClaudeDirectory("/custom", {}, "/home/me")).toBe("/custom");
    expect(resolveClaudeDirectory("~/logs", {}, "/home/me")).toBe(
      "/home/me/logs",
    );
    expect(
      resolveClaudeDirectory("", { CLAUDE_CONFIG_DIR: "/env" }, "/home/me"),
    ).toBe("/env");
    expect(resolveClaudeDirectory(undefined, {}, "/home/me")).toBe(
      "/home/me/.claude",
    );
  });
});

describe("createUsageScanner", () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "claude-usage-"));
    await mkdir(join(directory, "projects", "-work-app"), { recursive: true });
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  const file = (name: string) => join(directory, "projects", "-work-app", name);

  it("reads the requests of every log and skips other lines", async () => {
    await writeFile(
      file("a.jsonl"),
      [request("1", 10), '{"type":"user"}', "garbage", request("2", 20)].join(
        "\n",
      ),
    );
    await writeFile(file("b.jsonl"), request("3", 30, "s2"));
    await writeFile(file("notes.txt"), request("4", 40));
    const scanner = createUsageScanner({ getDirectory: () => directory });
    const { records } = await scanner.scan();
    expect(records.map((r) => r.tokens.output).sort()).toEqual([10, 20, 30]);
  });

  it("reads the logs of subagents in the folder of their session", async () => {
    await mkdir(join(directory, "projects", "-work-app", "s1", "subagents"), {
      recursive: true,
    });
    await writeFile(file("a.jsonl"), request("1", 10));
    await writeFile(
      join(
        directory,
        "projects",
        "-work-app",
        "s1",
        "subagents",
        "agent-1.jsonl",
      ),
      request("2", 20),
    );
    const scanner = createUsageScanner({ getDirectory: () => directory });
    expect(
      (await scanner.scan()).records.map((r) => r.tokens.output).sort(),
    ).toEqual([10, 20]);
  });

  it("reads who each session ran as", async () => {
    const owner = JSON.stringify({
      type: "session-owner",
      accountUuid: "acc-1",
      organizationUuid: "org-1",
      sessionId: "s1",
    });
    await writeFile(file("a.jsonl"), [owner, request("1", 10)].join("\n"));
    const scanner = createUsageScanner({ getDirectory: () => directory });
    const { records, owners } = await scanner.scan();
    expect(records).toHaveLength(1);
    expect(owners.get("s1")).toEqual({
      sessionId: "s1",
      accountUuid: "acc-1",
      organizationUuid: "org-1",
    });
  });

  it("reads what each session is called", async () => {
    const title = JSON.stringify({
      type: "ai-title",
      sessionId: "s1",
      aiTitle: "Fix the build",
    });
    await writeFile(file("a.jsonl"), [title, request("1", 10)].join("\n"));
    const scanner = createUsageScanner({ getDirectory: () => directory });
    expect((await scanner.scan()).titles.get("s1")).toBe("Fix the build");
  });

  it("counts a request that is in two logs once", async () => {
    await writeFile(file("a.jsonl"), request("1", 10));
    await writeFile(file("b.jsonl"), request("1", 10));
    const scanner = createUsageScanner({ getDirectory: () => directory });
    expect((await scanner.scan()).records).toHaveLength(1);
  });

  it("reads only the files that changed", async () => {
    const messages: string[] = [];
    await writeFile(file("a.jsonl"), request("1", 10));
    const scanner = createUsageScanner({
      getDirectory: () => directory,
      log: (message) => messages.push(message),
    });
    await scanner.scan();
    await scanner.scan();
    expect(messages[1]).toContain("Read 0 of 1");

    await writeFile(file("a.jsonl"), `${request("1", 10)}\n${request("2", 5)}`);
    await utimes(file("a.jsonl"), new Date(), new Date(Date.now() + 5000));
    expect((await scanner.scan()).records).toHaveLength(2);
    expect(messages[2]).toContain("Read 1 of 1");
  });

  it("forgets deleted logs", async () => {
    await writeFile(file("a.jsonl"), request("1", 10));
    const scanner = createUsageScanner({ getDirectory: () => directory });
    await scanner.scan();
    await rm(file("a.jsonl"));
    expect((await scanner.scan()).records).toHaveLength(0);
  });

  it("finds nothing when the folder does not exist", async () => {
    const scanner = createUsageScanner({
      getDirectory: () => join(directory, "missing"),
    });
    expect((await scanner.scan()).records).toEqual([]);
  });
});
