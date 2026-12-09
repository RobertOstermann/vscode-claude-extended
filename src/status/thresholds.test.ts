import { describe, expect, it } from "vitest";

import { getLevel } from "@/status/thresholds";

describe("getLevel", () => {
  const thresholds = { warning: 70, critical: 85 };

  it("is normal below the warning threshold", () => {
    expect(getLevel(0, thresholds)).toBe("normal");
    expect(getLevel(69.9, thresholds)).toBe("normal");
  });

  it("is a warning from the warning threshold", () => {
    expect(getLevel(70, thresholds)).toBe("warning");
    expect(getLevel(84.9, thresholds)).toBe("warning");
  });

  it("is critical from the critical threshold", () => {
    expect(getLevel(85, thresholds)).toBe("critical");
    expect(getLevel(100, thresholds)).toBe("critical");
  });
});
