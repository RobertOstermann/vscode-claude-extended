import { describe, expect, it } from "vitest";

import { tryParseJson } from "@/common/json";

describe("tryParseJson", () => {
  it("parses valid JSON", () => {
    expect(tryParseJson('{"a":[1,null]}')).toEqual({ a: [1, null] });
  });

  it("returns undefined for text that is not JSON", () => {
    expect(tryParseJson("{")).toBeUndefined();
    expect(tryParseJson("")).toBeUndefined();
  });
});
