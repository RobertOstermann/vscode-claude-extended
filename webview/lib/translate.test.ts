import { createTranslate } from "@webview/lib/I18n";
import { describe, expect, it } from "vitest";

describe("createTranslate", () => {
  const t = createTranslate({
    resets: "resets {0} (in {1})",
    refresh: "Refresh",
  });

  it("fills in the values", () => {
    expect(t("resets", "14:10", "4h")).toBe("resets 14:10 (in 4h)");
  });

  it("leaves a text without values alone", () => {
    expect(t("refresh")).toBe("Refresh");
  });

  it("keeps the placeholder when a value is missing, and falls back to the key", () => {
    expect(t("resets", "14:10")).toBe("resets 14:10 (in {1})");
    expect(t("title")).toBe("title");
  });
});
