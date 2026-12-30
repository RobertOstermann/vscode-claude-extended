import { describe, expect, it } from "vitest";

import type { CswapList } from "@/cswap/types";
import type { PollerState } from "@/status/poller";
import { buildTooltip } from "@/status/tooltip";
import { loadList } from "~/helpers";

const fetchedAtMs = Date.parse("2026-12-09T15:35:45Z");
const thresholds = { warning: 70, critical: 85 };

const stateOf = (overrides: Partial<PollerState>): PollerState => ({
  phase: "ready",
  list: undefined,
  polledAtMs: undefined,
  error: undefined,
  nextRunAtMs: undefined,
  refreshing: false,
  ...overrides,
});

/** The tooltip `minutes` after the reading, as Markdown text. */
const render = (state: PollerState, minutes = 1): string => {
  const nowMs = fetchedAtMs + minutes * 60_000;
  const tooltip = buildTooltip(
    state,
    {
      nowMs,
      polledAtMs: state.polledAtMs ?? nowMs,
      staleAfterMs: 30 * 60_000,
    },
    thresholds,
  );
  return (tooltip as unknown as { value: string }).value;
};

/** The Markdown without the color spans, to check the words. */
const plain = (markdown: string): string =>
  markdown.replace(/<\/?span[^>]*>/g, "");

const withList = (list: CswapList, overrides: Partial<PollerState> = {}) =>
  stateOf({ list, polledAtMs: fetchedAtMs + 1000, ...overrides });

describe("account list", () => {
  const raw = render(withList(loadList("list-ok.json")));
  const text = plain(raw);

  it("shows every account with its plan", () => {
    expect(text).toContain("user1@example\\.com");
    expect(text).toContain("user2@example\\.com");
    expect(text).toContain("Pro");
    expect(text).toContain("Example Org");
    expect(text).toContain("Enterprise");
  });

  it("says when Claude Code picks up a switched account, with several accounts", () => {
    expect(text).toContain("After switching, Claude Code");
    const single = loadList("list-ok.json");
    single.accounts = single.accounts.slice(0, 1);
    expect(plain(render(withList(single)))).not.toContain("After switching");
  });

  it("shows the active account first", () => {
    expect(text.indexOf("user1@")).toBeLessThan(text.indexOf("user2@"));
    const reversed = loadList("list-ok.json");
    reversed.accounts = [...reversed.accounts].reverse();
    const reorderedText = render(withList(reversed));
    expect(reorderedText.indexOf("user1@")).toBeLessThan(
      reorderedText.indexOf("user2@"),
    );
  });

  it("shows both usage windows of the active account", () => {
    expect(text).toContain("**Session** **6%**");
    expect(text).toContain("**Weekly** **18%**");
    expect(text).toContain("resets");
  });

  it("has a Switch link for an account that is not active, and only for it", () => {
    const switchLinks =
      text.match(/\(command:claude-extended\.switchAccount\?[^)]*\)/g) ?? [];
    expect(switchLinks).toContain(
      `(command:claude-extended.switchAccount?${encodeURIComponent("[2]")})`,
    );
    expect(switchLinks).not.toContain(
      `(command:claude-extended.switchAccount?${encodeURIComponent("[1]")})`,
    );
  });

  it("has Refresh and Switch account links in the footer", () => {
    expect(text).toContain("(command:claude-extended.refresh)");
    expect(text).toContain("Switch account...");
    expect(text).toContain("Updated");
  });

  it("says in short, dimmed text that an inactive account shows usage while active", () => {
    const list = loadList("list-ok.json");
    list.accounts[1]!.plan = { label: "Max", expired: false };
    const inactive = render(withList(list));
    expect(plain(inactive)).toContain("Usage shows while active.");
    expect(plain(inactive)).not.toContain("Usage unavailable.");
    expect(inactive).toMatch(
      /<span style="color:var\(--vscode-descriptionForeground\);">Usage shows while active\.<\/span>/,
    );
  });

  it("shows no usage notice or limits for an Enterprise account", () => {
    expect(text).not.toContain("Usage shows while active.");
    const list = loadList("list-ok.json");
    list.accounts[0]!.plan = { label: "Enterprise", expired: false };
    const enterprise = plain(render(withList(list)));
    expect(enterprise).not.toContain("**Session**");
    expect(enterprise).not.toContain("**Weekly**");
  });

  it("still explains an unavailable usage of the active account", () => {
    const list = loadList("list-ok.json");
    list.accounts[0]!.usage = null;
    list.accounts[0]!.usageStatus = "unavailable";
    expect(render(withList(list))).toContain("Usage unavailable.");
  });
});

describe("rate limited", () => {
  const list = loadList("synthetic-rate-limited.json");

  it("shows the last reading, how old it is, and when it will be tried again", () => {
    const text = plain(render(withList(list), 6));
    expect(text).toContain("**Session** **6%**");
    expect(text).toContain("Reading from 6m ago");
    expect(text).toContain("Rate limited by Anthropic. Trying again around");
  });

  it("shows the old numbers as unknown once they are too old", () => {
    const text = render(withList(list), 45);
    expect(text).toContain("**Session** --");
    expect(text).toContain("reading too old");
  });

  it("offers to sign in again when the login expired, with the account number", () => {
    const text = render(withList(list), 6);
    expect(text).toContain("Login expired.");
    expect(text).toContain(
      `(command:claude-extended.signInAgain?${encodeURIComponent("[2]")})`,
    );
  });
});

describe("errors", () => {
  it("explains that cswap is missing, with links to install it and set the path", () => {
    const text = render(
      stateOf({ error: { kind: "not-installed", message: "x" } }),
    );
    expect(text).toContain("cswap was not found");
    expect(text).toContain("(command:claude-extended.installCswap)");
    expect(text).toContain("workbench.action.openSettings");
  });

  it("offers to sign in when there are no accounts", () => {
    const text = render(
      stateOf({ error: { kind: "no-accounts", message: "x" } }),
    );
    expect(text).toContain("no accounts yet");
    expect(text).toContain("(command:claude-extended.addAccount)");
  });

  it("describes other failures in words, with a link to the log", () => {
    const text = render(stateOf({ error: { kind: "timeout", message: "x" } }));
    expect(text).toContain("cswap took too long to answer\\.");
    expect(text).toContain("(command:claude-extended.showOutput)");
  });

  it("shows cswap's own message for a failure it reported, escaped", () => {
    const text = render(
      stateOf({ error: { kind: "failed", message: "bad *thing* [x](y)" } }),
    );
    expect(text).toContain("bad \\*thing\\* \\[x\\]\\(y\\)");
  });

  it("keeps showing the list, with the problem on top, after a failed refresh", () => {
    const text = plain(
      render(
        withList(loadList("list-ok.json"), {
          error: { kind: "timeout", message: "x" },
        }),
      ),
    );
    expect(text.indexOf("Could not reach cswap")).toBeLessThan(
      text.indexOf("user1@"),
    );
    expect(text).toContain("**Session** **6%**");
  });

  it("says it is loading at first", () => {
    expect(render(stateOf({ phase: "loading" }))).toContain("Loading usage...");
  });
});

describe("safety", () => {
  it("only allows this extension's commands and the settings command", () => {
    const tooltip = buildTooltip(
      withList(loadList("list-ok.json")),
      {
        nowMs: fetchedAtMs,
        polledAtMs: fetchedAtMs,
        staleAfterMs: 30 * 60_000,
      },
      thresholds,
    ) as unknown as {
      isTrusted: { enabledCommands: string[] };
      supportThemeIcons: boolean;
    };

    expect(tooltip.supportThemeIcons).toBe(true);
    for (const command of tooltip.isTrusted.enabledCommands) {
      expect(command).toMatch(
        /^(claude-extended\.|workbench\.action\.openSettings$)/,
      );
    }
  });

  it("escapes Markdown in an email or alias, so it cannot add links", () => {
    const list = loadList("list-ok.json");
    list.accounts[1]!.alias = "[click](command:evil)";
    const text = render(withList(list));
    expect(text).not.toContain("[click](command:evil)");
    expect(text).toContain("\\[click\\]\\(command:evil\\)");
  });
});

describe("colors and extra details", () => {
  const colorOf = (markdown: string, label: string): string | undefined =>
    new RegExp(
      `\\*\\*${label}\\*\\* <span style="color:var\\(--vscode-([a-zA-Z-]+)\\)`,
    ).exec(markdown)?.[1];

  const withUsage = (fiveHourPct: number) => {
    const list = loadList("list-ok.json");
    list.accounts[0]!.usage!.fiveHour!.pct = fiveHourPct;
    return render(withList(list));
  };

  it("colors a window by how full it is", () => {
    expect(colorOf(withUsage(10), "Session")).toBe("charts-green");
    expect(colorOf(withUsage(75), "Session")).toBe("charts-yellow");
    expect(colorOf(withUsage(90), "Session")).toBe("charts-red");
  });

  it("uses the thresholds it is given", () => {
    const list = loadList("list-ok.json");
    const nowMs = fetchedAtMs + 60_000;
    const tooltip = buildTooltip(
      withList(list),
      { nowMs, polledAtMs: nowMs, staleAfterMs: 30 * 60_000 },
      { warning: 5, critical: 50 },
    );
    expect(
      colorOf((tooltip as unknown as { value: string }).value, "Session"),
    ).toBe("charts-yellow");
  });

  it("allows HTML so the colors show", () => {
    const nowMs = fetchedAtMs;
    const tooltip = buildTooltip(
      withList(loadList("list-ok.json")),
      { nowMs, polledAtMs: nowMs, staleAfterMs: 30 * 60_000 },
      thresholds,
    );
    expect((tooltip as unknown as { supportHtml: boolean }).supportHtml).toBe(
      true,
    );
  });

  it("shows the expected pace of the weekly window", () => {
    expect(plain(render(withList(loadList("list-ok.json"))))).toContain(
      "50% expected by now",
    );
  });

  it("says when the limit will run out", () => {
    const list = loadList("list-ok.json");
    const week = list.accounts[0]!.usage!.sevenDay!;
    week.willLastToReset = false;
    week.projectedExhaustionAt = "2026-12-11T12:00:00Z";
    expect(plain(render(withList(list)))).toContain(
      "on track to run out around",
    );
  });

  it("shows limits that apply to one model", () => {
    const list = loadList("list-ok.json");
    list.accounts[0]!.usage!.scoped = [
      { name: "Opus", pct: 42, resetsAt: "2026-12-13T04:00:00Z" },
    ];
    const text = plain(render(withList(list)));
    expect(text).toContain("**Opus** **42%**");
  });

  it("warns when the login is about to expire", () => {
    const list = loadList("list-ok.json");
    list.accounts[0]!.loginExpiresAt = "2026-12-11T00:00:00Z";
    expect(plain(render(withList(list)))).toContain("Login expires");
    expect(plain(render(withList(loadList("list-ok.json"))))).not.toContain(
      "Login expires",
    );
  });

  it("offers to sign in again when the login is about to expire", () => {
    const link = `(command:claude-extended.signInAgain?${encodeURIComponent("[1]")})`;
    const list = loadList("list-ok.json");
    expect(render(withList(list))).not.toContain(link);
    list.accounts[0]!.loginExpiresAt = "2026-12-11T00:00:00Z";
    expect(render(withList(list))).toContain(link);
  });

  it("offers to sign in only once when the login has expired", () => {
    const list = loadList("list-ok.json");
    list.accounts[0]!.loginExpiresAt = "2026-12-01T00:00:00Z";
    list.accounts[0]!.usageStatus = "relogin_required";
    const text = render(withList(list));
    expect(text.split("command:claude-extended.signInAgain")).toHaveLength(2);
  });

  it("says when the plan has expired", () => {
    const list = loadList("list-ok.json");
    list.accounts[0]!.plan!.expired = true;
    expect(plain(render(withList(list)))).toContain("Plan expired.");
  });
});

describe("estimated cost", () => {
  const costs = {
    total: { today: 1.5, week: 12, month: 40 },
    byAccount: new Map([[1, { today: 1, week: 8, month: 30 }]]),
  };
  const renderWith = (list: CswapList): string => {
    const nowMs = fetchedAtMs + 60_000;
    const tooltip = buildTooltip(
      withList(list),
      { nowMs, polledAtMs: nowMs, staleAfterMs: 30 * 60_000 },
      thresholds,
      costs,
    );
    return plain((tooltip as unknown as { value: string }).value);
  };

  it("shows the cost of an account and of all accounts", () => {
    const text = renderWith(loadList("list-ok.json"));
    expect(text).toContain("today $1.00");
    expect(text).toContain("30 days $30.00");
    expect(text).toContain("7 days $12.00");
  });

  it("shows nothing before the logs are read", () => {
    const text = plain(render(withList(loadList("list-ok.json"))));
    expect(text).not.toContain("today $");
  });
});
