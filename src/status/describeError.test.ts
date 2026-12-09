import { describe, expect, it } from "vitest";

import { CswapError } from "@/cswap/errors";
import type { CswapErrorKind } from "@/cswap/types";
import { describeCswapFailure, describeError } from "@/status/describeError";

describe("describeCswapFailure", () => {
  it.each<[CswapErrorKind, string]>([
    ["not-installed", "cswap was not found."],
    ["timeout", "cswap took too long to answer."],
    [
      "bad-output",
      "cswap printed something unexpected. See the log for details.",
    ],
    ["no-accounts", "cswap has no accounts yet."],
  ])("describes %s in words", (kind, expected) => {
    expect(describeCswapFailure(kind, "raw message")).toBe(expected);
  });

  it("passes on cswap's own message for a failure it reported", () => {
    expect(describeCswapFailure("failed", "Account 3 not found")).toBe(
      "Account 3 not found",
    );
  });
});

describe("describeError", () => {
  it("describes a CswapError by its kind", () => {
    expect(describeError(new CswapError("timeout", "raw"))).toBe(
      "cswap took too long to answer.",
    );
  });

  it("uses the message of any other error", () => {
    expect(describeError(new Error("oops"))).toBe("oops");
  });

  it("copes with something that is not an error", () => {
    expect(describeError("text")).toBe("text");
  });
});
