import { describe, expect, it } from "vitest";

import {
  dedupeRecords,
  parseLogLine,
  parseSessionTitle,
  pickTitles,
} from "@/usage/parse";

const line = (overrides: Record<string, unknown> = {}, usage = {}): string =>
  JSON.stringify({
    type: "assistant",
    uuid: "u1",
    requestId: "req_1",
    sessionId: "s1",
    timestamp: "2026-12-09T15:00:00.000Z",
    cwd: "/Users/me/repos/my-project",
    message: {
      id: "msg_1",
      model: "claude-opus-5-5",
      content: [],
      usage: {
        input_tokens: 2,
        output_tokens: 160,
        cache_read_input_tokens: 100,
        cache_creation_input_tokens: 50,
        cache_creation: {
          ephemeral_5m_input_tokens: 10,
          ephemeral_1h_input_tokens: 40,
        },
        server_tool_use: { web_search_requests: 1 },
        ...usage,
      },
    },
    ...overrides,
  });

describe("parseLogLine", () => {
  it("reads the tokens, model, session, and project of a request", () => {
    expect(parseLogLine(line(), "fallback")).toEqual({
      key: "msg_1:req_1",
      timestampMs: Date.parse("2026-12-09T15:00:00.000Z"),
      model: "claude-opus-5-5",
      sessionId: "s1",
      project: "my-project",
      tokens: {
        input: 2,
        output: 160,
        cacheRead: 100,
        cacheWrite5m: 10,
        cacheWrite1h: 40,
        webSearches: 1,
      },
    });
  });

  it("counts all cache writes as 5 minute writes when there is no split", () => {
    const record = parseLogLine(
      line({}, { cache_creation: undefined, cache_creation_input_tokens: 50 }),
      "fallback",
    );
    expect(record?.tokens.cacheWrite5m).toBe(50);
    expect(record?.tokens.cacheWrite1h).toBe(0);
  });

  it("falls back to the folder name when there is no cwd", () => {
    expect(parseLogLine(line({ cwd: undefined }), "folder")?.project).toBe(
      "folder",
    );
  });

  it("understands Windows paths", () => {
    expect(
      parseLogLine(line({ cwd: "C:\\Users\\me\\app" }), "x")?.project,
    ).toBe("app");
  });

  it("skips lines that are not requests", () => {
    expect(parseLogLine("not json", "x")).toBeUndefined();
    expect(
      parseLogLine('{"type":"user","message":{"content":"hi"}}', "x"),
    ).toBeUndefined();
    expect(parseLogLine(line({ timestamp: "nope" }), "x")).toBeUndefined();
    expect(
      parseLogLine(line({}, {}).replace("claude-opus-5-5", "<synthetic>"), "x"),
    ).toBeUndefined();
  });

  it("treats bad numbers as zero", () => {
    const record = parseLogLine(
      line({}, { input_tokens: "many", output_tokens: -5 }),
      "x",
    );
    expect(record?.tokens.input).toBe(0);
    expect(record?.tokens.output).toBe(0);
  });
});

describe("dedupeRecords", () => {
  it("keeps the most complete copy of a streamed request", () => {
    const partial = parseLogLine(line({}, { output_tokens: 10 }), "x")!;
    const complete = parseLogLine(line({}, { output_tokens: 160 }), "x")!;
    const other = parseLogLine(
      line({ requestId: "req_2" }, { output_tokens: 5 }),
      "x",
    )!;
    const result = dedupeRecords([partial, complete, partial, other]);
    expect(result).toHaveLength(2);
    expect(result.find((r) => r.key === complete.key)?.tokens.output).toBe(160);
  });
});

describe("parseSessionTitle", () => {
  const generated = (aiTitle: string): string =>
    JSON.stringify({ type: "ai-title", sessionId: "s1", aiTitle });
  const custom = (customTitle: string): string =>
    JSON.stringify({ type: "custom-title", sessionId: "s1", customTitle });

  it("reads generated and custom titles, and skips other lines", () => {
    expect(parseSessionTitle(generated(" Fix the build "))).toEqual({
      sessionId: "s1",
      title: "Fix the build",
      custom: false,
    });
    expect(parseSessionTitle(custom("Release"))?.custom).toBe(true);
    expect(parseSessionTitle(generated("  "))).toBeUndefined();
    expect(parseSessionTitle(line())).toBeUndefined();
    expect(parseSessionTitle('not json "ai-title"')).toBeUndefined();
  });

  it("picks the latest title, and a custom one over a generated one", () => {
    const pick = (...lines: string[]) =>
      pickTitles(lines.map((text) => parseSessionTitle(text)!)).get("s1")
        ?.title;
    expect(pick(generated("a"), generated("b"))).toBe("b");
    expect(pick(custom("mine"), generated("b"))).toBe("mine");
    expect(pick(custom("mine"), custom("newer"))).toBe("newer");
  });
});
