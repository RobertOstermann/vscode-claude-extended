import { join } from "path";
import { describe, expect, it } from "vitest";

import { commonBinDirectories } from "@/cswap/paths";

describe("commonBinDirectories", () => {
  it("starts with the user's own bin folder", () => {
    expect(commonBinDirectories("/home/me")).toEqual([
      join("/home/me", ".local", "bin"),
      "/opt/homebrew/bin",
      "/usr/local/bin",
    ]);
  });
});
