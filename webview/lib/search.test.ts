import { createSearch } from "@webview/lib/search";
import { describe, expect, it } from "vitest";

const rows = [
  { name: "Opus 5.5", detail: "claude-opus-5-5" },
  { name: "Sonnet 5.5", detail: "claude-sonnet-5-5" },
  { name: "murallink-web", detail: "Opus 5.5" },
  { name: "billing-service" },
];

describe("createSearch", () => {
  const search = createSearch(rows);

  it("returns every row for an empty query", () => {
    expect(search("")).toBe(rows);
    expect(search("   ")).toBe(rows);
  });

  it("finds a part of a word", () => {
    expect(search("sonn").map((row) => row.name)).toEqual(["Sonnet 5.5"]);
  });

  it("finds a row in spite of a typo", () => {
    expect(search("bilnig")[0]?.name).toBe("billing-service");
    expect(search("murallnk")[0]?.name).toBe("murallink-web");
  });

  it("also looks at the details", () => {
    expect(search("claude-sonnet").map((row) => row.name)).toContain(
      "Sonnet 5.5",
    );
  });

  it("puts a match in the name before a match in the details", () => {
    expect(search("opus").map((row) => row.name)[0]).toBe("Opus 5.5");
  });

  it("returns nothing when nothing is close", () => {
    expect(search("zzzzqq")).toEqual([]);
  });
});
