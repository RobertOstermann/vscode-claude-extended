import { describe, expect, it } from "vitest";

import {
  formatClock,
  formatDuration,
  formatPercent,
  parseTime,
} from "@/status/format";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe("parseTime", () => {
  it("parses ISO times", () => {
    expect(parseTime("2026-12-09T20:10:00Z")).toBe(
      Date.UTC(2026, 11, 9, 20, 10),
    );
  });

  it("returns undefined for empty or invalid values", () => {
    expect(parseTime(undefined)).toBeUndefined();
    expect(parseTime(null)).toBeUndefined();
    expect(parseTime("")).toBeUndefined();
    expect(parseTime("not a time")).toBeUndefined();
  });
});

describe("formatDuration", () => {
  it.each([
    [0, "<1m"],
    [-5 * MINUTE, "<1m"],
    [59_000, "<1m"],
    [MINUTE, "1m"],
    [12 * MINUTE, "12m"],
    [HOUR, "1h 0m"],
    [4 * HOUR + 44 * MINUTE, "4h 44m"],
    [DAY, "1d 0h"],
    [3 * DAY + 12 * HOUR + 59 * MINUTE, "3d 12h"],
  ])("formats %d ms as %s", (ms, expected) => {
    expect(formatDuration(ms)).toBe(expected);
  });
});

describe("formatPercent", () => {
  it("rounds to a whole percent", () => {
    expect(formatPercent(6)).toBe("6%");
    expect(formatPercent(17.6)).toBe("18%");
    expect(formatPercent(0.2)).toBe("0%");
  });
});

describe("formatClock", () => {
  // Local dates, so the tests do not depend on the time zone
  const now = new Date(2026, 11, 9, 9, 0).getTime();

  it("shows only the time for today", () => {
    const later = new Date(2026, 11, 9, 14, 10).getTime();
    expect(formatClock(later, now, "en-US")).toBe("2:10 PM");
  });

  it("shows the date as well for another day", () => {
    const another = new Date(2026, 11, 12, 22, 0).getTime();
    expect(formatClock(another, now, "en-US")).toBe("Dec 12, 10:00 PM");
  });
});
