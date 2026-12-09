import { describe, expect, it } from "vitest";

import { toErrorMessage } from "@/common/errors";

describe("toErrorMessage", () => {
  it("uses the message of an error", () => {
    expect(toErrorMessage(new TypeError("oops"))).toBe("oops");
  });

  it("copes with something that is not an error", () => {
    expect(toErrorMessage("text")).toBe("text");
    expect(toErrorMessage(undefined)).toBe("undefined");
  });
});
