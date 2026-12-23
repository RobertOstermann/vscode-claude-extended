import { mkdir, mkdtemp, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { hasWorkingSession, parseWorkingPid } from "@/keepAwake/sessions";

describe("parseWorkingPid", () => {
  it("gives the process of a busy session only", () => {
    expect(parseWorkingPid('{"pid":12,"status":"busy"}')).toBe(12);
    expect(parseWorkingPid('{"pid":12,"status":"idle"}')).toBeUndefined();
  });

  it("ignores text that is not the expected shape", () => {
    expect(parseWorkingPid("nope")).toBeUndefined();
    expect(parseWorkingPid('{"status":"busy"}')).toBeUndefined();
  });
});

describe("hasWorkingSession", () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "claude-sessions-"));
    await mkdir(join(directory, "sessions"));
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await rm(directory, { recursive: true, force: true });
  });

  const write = (name: string, status: string) =>
    writeFile(
      join(directory, "sessions", name),
      JSON.stringify({ pid: process.pid, status }),
    );

  it("finds a busy session among the others", async () => {
    await write("1.json", "idle");
    expect(await hasWorkingSession(directory)).toBe(false);
    await write("2.json", "busy");
    expect(await hasWorkingSession(directory)).toBe(true);
  });

  it("ignores a busy session whose process is gone", async () => {
    await write("1.json", "busy");
    vi.spyOn(process, "kill").mockImplementation(() => {
      throw Object.assign(new Error("gone"), { code: "ESRCH" });
    });
    expect(await hasWorkingSession(directory)).toBe(false);
  });

  it("ignores other files and a missing folder", async () => {
    await write("1.abc.key", "busy");
    expect(await hasWorkingSession(directory)).toBe(false);
    expect(await hasWorkingSession(join(directory, "missing"))).toBe(false);
  });
});
