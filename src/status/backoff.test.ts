import { describe, expect, it } from "vitest";

import { getFailureDelayMs, getSuccessDelayMs } from "@/status/backoff";

describe("getFailureDelayMs", () => {
  const middle = () => 0.5; // no jitter

  it("starts at 30 seconds and doubles", () => {
    expect([1, 2, 3, 4, 5].map((n) => getFailureDelayMs(n, middle))).toEqual([
      30_000, 60_000, 120_000, 240_000, 480_000,
    ]);
  });

  it("stops at 10 minutes", () => {
    expect(getFailureDelayMs(6, middle)).toBe(600_000);
    expect(getFailureDelayMs(50, middle)).toBe(600_000);
  });

  it("adds up to 20 percent of jitter either way", () => {
    expect(getFailureDelayMs(1, () => 0)).toBe(24_000);
    expect(getFailureDelayMs(1, () => 1)).toBe(36_000);
  });
});

describe("getSuccessDelayMs", () => {
  const nowMs = Date.parse("2026-12-09T15:00:00Z");
  const intervalMs = 120_000;
  const at = (offsetMs: number): string =>
    new Date(nowMs + offsetMs).toISOString();

  it("uses the interval when there is no retry time", () => {
    expect(getSuccessDelayMs({ intervalMs, retryAt: undefined, nowMs })).toBe(
      intervalMs,
    );
    expect(getSuccessDelayMs({ intervalMs, retryAt: null, nowMs })).toBe(
      intervalMs,
    );
    expect(getSuccessDelayMs({ intervalMs, retryAt: "garbage", nowMs })).toBe(
      intervalMs,
    );
  });

  it("uses the interval when the retry time has passed (Retry-After: 0)", () => {
    expect(getSuccessDelayMs({ intervalMs, retryAt: at(0), nowMs })).toBe(
      intervalMs,
    );
    expect(getSuccessDelayMs({ intervalMs, retryAt: at(-60_000), nowMs })).toBe(
      intervalMs,
    );
  });

  it("waits until the retry time, plus a margin, when that is later", () => {
    expect(
      getSuccessDelayMs({ intervalMs, retryAt: at(10 * 60_000), nowMs }),
    ).toBe(10 * 60_000 + 5_000);
  });

  it("never waits less than the interval", () => {
    expect(getSuccessDelayMs({ intervalMs, retryAt: at(30_000), nowMs })).toBe(
      intervalMs,
    );
  });

  it("never waits more than 15 minutes because of a retry time", () => {
    expect(
      getSuccessDelayMs({ intervalMs, retryAt: at(3 * 3600_000), nowMs }),
    ).toBe(15 * 60_000);
  });
});
