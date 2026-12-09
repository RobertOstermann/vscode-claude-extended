import { describe, expect, it } from "vitest";

import { colored, commandLink, dim, escape, usageBar } from "@/status/markdown";

const plain = (markdown: string): string =>
  markdown.replace(/<\/?span[^>]*>/g, "");

describe("escape", () => {
  it("escapes the characters Markdown reads", () => {
    expect(escape("[a](b) *c* `d`")).toBe("\\[a\\]\\(b\\) \\*c\\* \\`d\\`");
  });
});

describe("commandLink", () => {
  it("links to a command", () => {
    expect(commandLink("Go", "ext.go")).toBe("[Go](command:ext.go)");
  });

  it("passes the arguments as encoded JSON", () => {
    expect(commandLink("Go", "ext.go", [2])).toBe(
      `[Go](command:ext.go?${encodeURIComponent("[2]")})`,
    );
  });
});

describe("colored and dim", () => {
  it("wraps text in a theme color", () => {
    expect(colored("x", "charts-red")).toBe(
      '<span style="color:var(--vscode-charts-red);">x</span>',
    );
    expect(dim("x")).toBe(colored("x", "descriptionForeground"));
  });
});

describe("usageBar", () => {
  it("fills one segment for every 10 percent", () => {
    expect(plain(usageBar(0, "charts-green"))).toBe("▱".repeat(10));
    expect(plain(usageBar(34, "charts-green"))).toBe("▰▰▰▱▱▱▱▱▱▱");
    expect(plain(usageBar(100, "charts-red"))).toBe("▰".repeat(10));
  });

  it("colors the filled part, and keeps within 0 to 100", () => {
    expect(usageBar(150, "charts-red")).toBe(
      colored("▰".repeat(10), "charts-red"),
    );
    expect(plain(usageBar(-5, "charts-red"))).toBe("▱".repeat(10));
  });
});
