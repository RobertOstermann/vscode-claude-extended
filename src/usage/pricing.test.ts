import { describe, expect, it } from "vitest";

import { estimateCost, formatModelName } from "@/usage/pricing";
import type { TokenCounts } from "@/usage/types";

const tokens = (overrides: Partial<TokenCounts>): TokenCounts => ({
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite5m: 0,
  cacheWrite1h: 0,
  webSearches: 0,
  ...overrides,
});

describe("estimateCost", () => {
  // These two come from the `cost-state` entries in a real Claude Code log,
  // where Claude Code wrote the cost it worked out itself.
  it("matches the cost Claude Code logged for Opus", () => {
    const cost = estimateCost(
      "claude-opus-5-5",
      tokens({
        input: 1036,
        output: 5124,
        cacheRead: 510264,
        cacheWrite1h: 68024,
      }),
    );
    expect(cost).toBeCloseTo(0.7528688, 6);
  });

  it("matches the cost Claude Code logged for Haiku", () => {
    const cost = estimateCost(
      "claude-haiku-5-5",
      tokens({ input: 1193, output: 24 }),
    );
    expect(cost).toBeCloseTo(0.0001313, 7);
  });

  it("prices Sonnet and web searches", () => {
    expect(
      estimateCost(
        "claude-sonnet-5-5",
        tokens({ input: 1_000_000, output: 1_000_000, webSearches: 2 }),
      ),
    ).toBeCloseTo(2 + 10 + 0.02, 6);
  });

  it("charges 5 minute and 1 hour cache writes differently", () => {
    const base = { model: "claude-opus-5-5" };
    expect(
      estimateCost(base.model, tokens({ cacheWrite5m: 1_000_000 })),
    ).toBeCloseTo(5, 6);
    expect(
      estimateCost(base.model, tokens({ cacheWrite1h: 1_000_000 })),
    ).toBeCloseTo(8, 6);
  });

  it("returns undefined for a model without a known price", () => {
    expect(estimateCost("gpt-unknown", tokens({ input: 10 }))).toBeUndefined();
  });
});

describe("formatModelName", () => {
  it("makes model ids readable", () => {
    expect(formatModelName("claude-opus-5-5")).toBe("Opus 5.5");
    expect(formatModelName("claude-sonnet-5[1m]")).toBe("Sonnet 5");
    expect(formatModelName("claude-haiku-4-5-20251001")).toBe("Haiku 4.5");
  });

  it("leaves other ids alone", () => {
    expect(formatModelName("something-else")).toBe("something-else");
  });
});
