import type { DataTableColumnDef } from "@webview/lib/dataTable";
import { getHiddenColumnIds, matchesFuzzy } from "@webview/lib/dataTable";
import { describe, expect, it } from "vitest";

describe("matchesFuzzy", () => {
  it("matches everything for an empty search", () => {
    expect(matchesFuzzy("Opus 5.5", "")).toBe(true);
    expect(matchesFuzzy("Opus 5.5", "   ")).toBe(true);
  });

  it("matches a part of a word, in any case", () => {
    expect(matchesFuzzy("Sonnet 5.5", "sonn")).toBe(true);
    expect(matchesFuzzy("claude-sonnet-5-5", "CLAUDE-son")).toBe(true);
  });

  it("matches in spite of a typo", () => {
    expect(matchesFuzzy("billing-service", "bilnig")).toBe(true);
    expect(matchesFuzzy("murallink-web", "murallnk")).toBe(true);
  });

  it("does not match something unrelated", () => {
    expect(matchesFuzzy("Opus 5.5", "zzzzqq")).toBe(false);
  });
});

describe("getHiddenColumnIds", () => {
  it("lists the columns with meta.hide as hidden", () => {
    const columns = [
      { id: "name" },
      { id: "detail", meta: { hide: true } },
      { id: "key", meta: { hide: true, search: true } },
    ] as DataTableColumnDef<{ id: string }>[];
    expect(getHiddenColumnIds(columns)).toEqual({ detail: false, key: false });
  });
});
