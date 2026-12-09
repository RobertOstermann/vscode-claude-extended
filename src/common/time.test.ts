import { describe, expect, it } from "vitest";

import { parseTime, startOfDay } from "@/common/time";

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

describe("startOfDay", () => {
  it("gives local midnight of the same day", () => {
    expect(startOfDay(new Date(2026, 11, 9, 15, 30).getTime())).toEqual(
      new Date(2026, 11, 9),
    );
    expect(startOfDay(new Date(2026, 11, 9).getTime())).toEqual(
      new Date(2026, 11, 9),
    );
  });
});
