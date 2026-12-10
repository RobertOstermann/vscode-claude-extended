import { describe, expect, it } from "vitest";

import { getActiveAccount } from "@/cswap/accounts";
import type { CswapList } from "@/cswap/types";
import {
  formatWindows,
  getUsageLevel,
  hasKnownWindow,
  readAccount,
  readActiveAccount,
  STALE_MARKER_MS,
} from "@/status/reading";
import { loadList } from "~/helpers";

const MINUTE = 60_000;
const fetchedAtMs = Date.parse("2026-12-09T15:35:45Z");
const staleAfterMs = 30 * MINUTE;

/** The context `minutes` after the reading was fetched. */
const contextAt = (minutes: number) => {
  const nowMs = fetchedAtMs + minutes * MINUTE;
  return { nowMs, polledAtMs: nowMs - 1000, staleAfterMs };
};

const active = (list: CswapList, minutes: number) =>
  readActiveAccount(list, contextAt(minutes))!;

describe("readAccount: live usage", () => {
  const list = loadList("list-ok.json");

  it("reads both windows", () => {
    const { reading } = active(list, 1);
    expect(reading.source).toBe("live");
    expect(reading.fiveHour.pct).toBe(6);
    expect(reading.sevenDay.pct).toBe(18);
    expect(reading.stale).toBe(false);
    expect(reading.fetchedAtMs).toBe(fetchedAtMs);
  });

  it("reads the reset time and the pace of the weekly window", () => {
    const { reading } = active(list, 1);
    expect(reading.fiveHour.resetsAtMs).toBe(
      Date.parse("2026-12-09T20:10:00.403507Z"),
    );
    expect(reading.sevenDay.willLastToReset).toBe(true);
    expect(reading.sevenDay.aheadOfPace).toBe(false);
  });

  it("marks the reading stale after 10 minutes, but still shows it", () => {
    const { reading } = active(list, STALE_MARKER_MS / MINUTE + 1);
    expect(reading.stale).toBe(true);
    expect(reading.fiveHour.pct).toBe(6);
  });

  it("shows a reading as unknown after the stale limit", () => {
    const { reading } = active(list, 31);
    expect(reading.fiveHour.pct).toBeUndefined();
    expect(reading.fiveHour.unknownReason).toBe("too-old");
    expect(reading.sevenDay.unknownReason).toBe("too-old");
  });

  it("shows a window that has reset as unknown", () => {
    const afterReset =
      (Date.parse("2026-12-09T20:10:01Z") - fetchedAtMs) / MINUTE;
    const { reading } = active(list, afterReset);
    expect(reading.fiveHour.unknownReason).toBe("reset");
  });
});

describe("readAccount: rate limited, with a last good reading", () => {
  const list = loadList("synthetic-rate-limited.json");

  it("uses the last good reading and marks it stale", () => {
    const { account, reading } = active(list, 6);
    expect(account.usageStatus).toBe("unavailable");
    expect(account.usageError).toBe("http-429");
    expect(reading.source).toBe("last-good");
    expect(reading.stale).toBe(true);
    expect(reading.fiveHour.pct).toBe(6);
    expect(reading.fetchedAtMs).toBe(fetchedAtMs);
  });

  it("stops showing the last good reading once it is too old", () => {
    const { reading } = active(list, 45);
    expect(reading.source).toBe("last-good");
    expect(reading.fiveHour.pct).toBeUndefined();
  });

  it("has nothing to show for an account without any reading", () => {
    const second = list.accounts[1]!;
    const reading = readAccount(second, contextAt(1));
    expect(second.usageStatus).toBe("relogin_required");
    expect(reading.source).toBe("none");
    expect(reading.fiveHour.unknownReason).toBe("missing");
  });
});

describe("readActiveAccount", () => {
  it("returns nothing when there is no active account", () => {
    const list = loadList("list-ok.json");
    const none: CswapList = {
      ...list,
      activeAccountNumber: undefined,
      accounts: list.accounts.map((account) => ({ ...account, active: false })),
    };
    expect(getActiveAccount(none)).toBeUndefined();
    expect(readActiveAccount(none, contextAt(1))).toBeUndefined();
  });
});

describe("formatWindows", () => {
  const list = loadList("list-ok.json");

  it("shows both windows", () => {
    expect(formatWindows(active(list, 1).reading, true)).toBe("6% · 18%");
  });

  it("can leave out the weekly window", () => {
    expect(formatWindows(active(list, 1).reading, false)).toBe("6%");
  });

  it("shows -- for unknown numbers", () => {
    expect(formatWindows(active(list, 31).reading, true)).toBe("– · –");
  });
});

describe("getUsageLevel", () => {
  const thresholds = { warning: 70, critical: 85 };
  const level = (fiveHour: number, sevenDay: number, showWeekly = true) => {
    const list = loadList("list-ok.json");
    const account = {
      ...list.accounts[0]!,
      usage: {
        fiveHour: { ...list.accounts[0]!.usage!.fiveHour!, pct: fiveHour },
        sevenDay: { ...list.accounts[0]!.usage!.sevenDay!, pct: sevenDay },
      },
    };
    return getUsageLevel(
      readAccount(account, contextAt(1)),
      showWeekly,
      thresholds,
    );
  };

  it("is normal below the warning threshold", () => {
    expect(level(10, 20)).toBe("normal");
    expect(level(69.9, 0)).toBe("normal");
  });

  it("is a warning from the warning threshold", () => {
    expect(level(70, 0)).toBe("warning");
    expect(level(0, 84.9)).toBe("warning");
  });

  it("is critical from the critical threshold, in either window", () => {
    expect(level(85, 0)).toBe("critical");
    expect(level(0, 100)).toBe("critical");
  });

  it("ignores the weekly window when it is not shown", () => {
    expect(level(10, 99, false)).toBe("normal");
  });

  it("does not count unknown numbers", () => {
    const list = loadList("list-ok.json");
    const reading = active(list, 31).reading;
    expect(getUsageLevel(reading, true, thresholds)).toBe("normal");
  });
});

describe("hasKnownWindow", () => {
  const list = loadList("list-ok.json");

  it("is false when no number is known", () => {
    expect(hasKnownWindow(active(list, 31).reading, true)).toBe(false);
  });

  it("is true when a number is known", () => {
    expect(hasKnownWindow(active(list, 1).reading, true)).toBe(true);
  });
});
