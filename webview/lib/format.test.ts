import {
  formatCompact,
  formatCost,
  formatDay,
  share,
  usageTone,
} from "@webview/lib/format";
import { describe, expect, it } from "vitest";

describe("formatCost", () => {
  it("formats dollars with cents", () => {
    expect(formatCost(12.345, "en-US")).toBe("$12.35");
    expect(formatCost(0, "en-US")).toBe("$0.00");
  });

  it("marks a very small amount instead of showing zero", () => {
    expect(formatCost(0.0004, "en-US")).toBe("<$0.01");
  });

  it("drops the cents for large amounts", () => {
    expect(formatCost(12345.6, "en-US")).toBe("$12,346");
  });
});

describe("formatCompact", () => {
  it("shortens big numbers", () => {
    expect(formatCompact(812, "en-US")).toBe("812");
    expect(formatCompact(34_500, "en-US")).toBe("34.5K");
    expect(formatCompact(1_900_000_000, "en-US")).toBe("1.9B");
  });
});

describe("formatDay", () => {
  it("formats a local date key without a time zone shift", () => {
    expect(formatDay("2026-12-09", "en-US")).toBe("Dec 9");
    expect(formatDay("2026-01-01", "en-US")).toBe("Jan 1");
  });
});

describe("usageTone", () => {
  const thresholds = { warning: 70, critical: 85 };
  it("goes from success to warning to destructive", () => {
    expect(usageTone(69, thresholds)).toBe("success");
    expect(usageTone(70, thresholds)).toBe("warning");
    expect(usageTone(85, thresholds)).toBe("destructive");
  });
});

describe("share", () => {
  it("gives the percent of a part in a whole", () => {
    expect(share(1, 4)).toBe(25);
    expect(share(4, 4)).toBe(100);
  });

  it("is 0 when the whole is 0", () => {
    expect(share(0, 0)).toBe(0);
    expect(share(3, 0)).toBe(0);
  });
});
