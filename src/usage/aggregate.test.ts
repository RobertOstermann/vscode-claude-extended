import { describe, expect, it } from "vitest";

import {
  dateKey,
  MAX_SESSIONS,
  summarize,
  totalTokens,
} from "@/usage/aggregate";
import type { UsageRecord } from "@/usage/types";

const nowMs = new Date(2026, 11, 9, 15, 0).getTime();
const daysAgo = (days: number, hour = 12): number =>
  new Date(2026, 11, 9 - days, hour, 0).getTime();

let counter = 0;
const record = (overrides: Partial<UsageRecord> = {}): UsageRecord => ({
  key: `k${counter++}`,
  timestampMs: daysAgo(0),
  model: "claude-opus-5-5",
  sessionId: "s1",
  project: "app",
  tokens: {
    input: 1_000_000,
    output: 0,
    cacheRead: 0,
    cacheWrite5m: 0,
    cacheWrite1h: 0,
    webSearches: 0,
  },
  ...overrides,
});

describe("summarize", () => {
  it("names the sessions that have a title", () => {
    const summary = summarize(
      [record(), record({ sessionId: "s2" })],
      "7d",
      nowMs,
      new Map([["s1", "Fix the build"]]),
    );
    expect(
      Object.fromEntries(
        summary.sessions.map((session) => [session.sessionId, session.title]),
      ),
    ).toEqual({ s1: "Fix the build", s2: undefined });
  });

  it("adds up tokens, requests, and cost", () => {
    const summary = summarize([record(), record()], "7d", nowMs);
    expect(summary.totals.requests).toBe(2);
    expect(summary.totals.input).toBe(2_000_000);
    expect(summary.totals.costUsd).toBeCloseTo(8, 6);
    expect(totalTokens(summary.totals)).toBe(2_000_000);
  });

  it("has an entry for every day of the range, empty days included", () => {
    const summary = summarize(
      [record({ timestampMs: daysAgo(3) })],
      "7d",
      nowMs,
    );
    expect(summary.days).toHaveLength(7);
    expect(summary.days[0]?.date).toBe(dateKey(daysAgo(6)));
    expect(summary.days.at(-1)?.date).toBe(dateKey(nowMs));
    expect(summary.days[3]?.requests).toBe(1);
    expect(summary.days[0]?.requests).toBe(0);
  });

  it("leaves out requests before the range", () => {
    const summary = summarize(
      [record({ timestampMs: daysAgo(10) }), record()],
      "7d",
      nowMs,
    );
    expect(summary.totals.requests).toBe(1);
    expect(
      summarize([record({ timestampMs: daysAgo(10) })], "30d", nowMs).totals
        .requests,
    ).toBe(1);
  });

  it("starts at the first request for all time", () => {
    const summary = summarize(
      [record({ timestampMs: daysAgo(20) })],
      "all",
      nowMs,
    );
    expect(summary.days).toHaveLength(21);
  });

  it("shows one empty day when there is nothing", () => {
    const summary = summarize([], "all", nowMs);
    expect(summary.days).toHaveLength(1);
    expect(summary.totals.requests).toBe(0);
  });

  it("groups by model, project, and session, most expensive first", () => {
    const summary = summarize(
      [
        record({
          model: "claude-sonnet-5-5",
          project: "cheap",
          sessionId: "a",
        }),
        record({ project: "costly", sessionId: "b" }),
        record({ project: "costly", sessionId: "b", timestampMs: daysAgo(1) }),
      ],
      "7d",
      nowMs,
    );
    expect(summary.models.map((m) => m.model)).toEqual([
      "claude-opus-5-5",
      "claude-sonnet-5-5",
    ]);
    expect(summary.projects.map((p) => p.project)).toEqual(["costly", "cheap"]);
    expect(summary.sessions[0]).toMatchObject({
      sessionId: "b",
      requests: 2,
      firstMs: daysAgo(1),
      lastMs: daysAgo(0),
    });
    expect(summary.sessionCount).toBe(2);
  });

  it("splits a day's cost by model", () => {
    const summary = summarize(
      [record(), record({ model: "claude-sonnet-5-5" })],
      "7d",
      nowMs,
    );
    const today = summary.days.at(-1)!;
    expect(today.byModel["claude-opus-5-5"]).toBeCloseTo(4, 6);
    expect(today.byModel["claude-sonnet-5-5"]).toBeCloseTo(2, 6);
  });

  it("counts requests of unknown models without a cost", () => {
    const summary = summarize([record({ model: "mystery-1" })], "7d", nowMs);
    expect(summary.totals.unpricedRequests).toBe(1);
    expect(summary.totals.costUsd).toBe(0);
    expect(summary.days.at(-1)?.byModel).toEqual({});
  });

  it("lists a limited number of sessions", () => {
    const records = Array.from({ length: MAX_SESSIONS + 5 }, (_, index) =>
      record({ sessionId: `s${index}` }),
    );
    const summary = summarize(records, "7d", nowMs);
    expect(summary.sessions).toHaveLength(MAX_SESSIONS);
    expect(summary.sessionCount).toBe(MAX_SESSIONS + 5);
  });
});
