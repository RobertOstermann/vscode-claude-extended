import { describe, expect, it } from "vitest";
import { z } from "zod";

import { lenient } from "@/common/zod";

describe("lenient", () => {
  const schema = z.object({ count: lenient(z.number()) });

  it("keeps a value that parses", () => {
    expect(schema.parse({ count: 3 }).count).toBe(3);
  });

  it("treats a missing or malformed value as missing", () => {
    expect(schema.parse({}).count).toBeUndefined();
    expect(schema.parse({ count: "three" }).count).toBeUndefined();
  });

  it("keeps null", () => {
    expect(schema.parse({ count: null }).count).toBeNull();
  });
});
