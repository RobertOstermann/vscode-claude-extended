import { describe, expect, it } from "vitest";

import { buildDashboardHtml, createNonce } from "@/dashboard/html";
import { isWebviewMessage } from "@/dashboard/protocol";

describe("createNonce", () => {
  it("makes a different hex value every time", () => {
    const first = createNonce();
    expect(first).toMatch(/^[0-9a-f]{32}$/);
    expect(createNonce()).not.toBe(first);
  });
});

describe("buildDashboardHtml", () => {
  const html = buildDashboardHtml({
    title: "Usage <&>",
    language: "en-US",
    nonce: "abc123",
    cspSource: "vscode-resource:",
    scriptUri: "vscode-resource:/main.js",
    styleUri: "vscode-resource:/main.css",
  });

  it("only allows the script with the nonce, and no inline styles or scripts", () => {
    expect(html).toContain("script-src &#39;nonce-abc123&#39;");
    expect(html).toContain("default-src &#39;none&#39;");
    expect(html).not.toContain("unsafe-inline");
    expect(html).toContain(
      '<script nonce="abc123" src="vscode-resource:/main.js">',
    );
  });

  it("loads the style and has a root element", () => {
    expect(html).toContain('href="vscode-resource:/main.css"');
    expect(html).toContain('<div id="root"></div>');
  });

  it("escapes the title", () => {
    expect(html).toContain("<title>Usage &lt;&amp;&gt;</title>");
  });
});

describe("isWebviewMessage", () => {
  it("accepts the messages of the dashboard", () => {
    expect(isWebviewMessage({ type: "ready" })).toBe(true);
    expect(isWebviewMessage({ type: "setRange", range: "30d" })).toBe(true);
    expect(isWebviewMessage({ type: "switchAccount", number: 2 })).toBe(true);
  });

  it("rejects everything else", () => {
    expect(isWebviewMessage(undefined)).toBe(false);
    expect(isWebviewMessage("ready")).toBe(false);
    expect(isWebviewMessage({ type: "setRange", range: "1y" })).toBe(false);
    expect(isWebviewMessage({ type: "switchAccount", number: "2" })).toBe(
      false,
    );
    expect(isWebviewMessage({ type: "run", command: "rm" })).toBe(false);
  });
});
