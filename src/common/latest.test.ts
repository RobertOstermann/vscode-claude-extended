import { describe, expect, it } from "vitest";

import { createLatest } from "@/common/latest";

describe("createLatest", () => {
  it("is true for the latest call only", () => {
    const latest = createLatest();
    const first = latest.start();
    expect(first()).toBe(true);
    const second = latest.start();
    expect(first()).toBe(false);
    expect(second()).toBe(true);
  });

  it("keeps separate counts for separate instances", () => {
    const a = createLatest().start();
    createLatest().start();
    expect(a()).toBe(true);
  });
});
