import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CswapError } from "@/cswap/errors";
import type { CswapList } from "@/cswap/types";
import type { Poller, PollerState } from "@/status/poller";
import { createPoller, INITIAL_POLLER_STATE } from "@/status/poller";
import { loadList } from "~/helpers";

const SECOND = 1000;
const INTERVAL = 120 * SECOND;

let fetchList: ReturnType<typeof vi.fn<() => Promise<CswapList>>>;
let onChange: ReturnType<typeof vi.fn<(state: PollerState) => void>>;
let poller: Poller;

const make = () =>
  createPoller({
    fetchList,
    getIntervalMs: () => INTERVAL,
    onChange,
    random: () => 0.5, // no jitter
  });

/** Lets the timers and the promises run for this long. */
const advance = (ms: number) => vi.advanceTimersByTimeAsync(ms);

/** Starts, and lets the first call finish. */
const start = async () => {
  poller.start();
  await advance(0);
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-09T15:36:00Z"));
  fetchList = vi.fn<() => Promise<CswapList>>();
  onChange = vi.fn<(state: PollerState) => void>();
  poller = make();
});

afterEach(() => {
  poller.stop();
  vi.useRealTimers();
});

describe("fallback", () => {
  it("shows the fallback list when cswap fails", async () => {
    const list = loadList("list-ok.json");
    fetchList.mockRejectedValue(new CswapError("not-installed", "missing"));
    poller = createPoller({
      fetchList,
      fetchFallbackList: () => Promise.resolve(list),
      getIntervalMs: () => INTERVAL,
      onChange,
    });

    await start();

    const state = poller.getState();
    expect(state.list).toBe(list);
    expect(state.polledAtMs).toBe(Date.now());
    expect(state.error?.kind).toBe("not-installed");
  });
});

describe("polling", () => {
  it("starts in loading, then has the list", async () => {
    fetchList.mockResolvedValue(loadList("list-ok.json"));
    expect(poller.getState()).toEqual(INITIAL_POLLER_STATE);

    await start();

    const state = poller.getState();
    expect(state.phase).toBe("ready");
    expect(state.list?.accounts).toHaveLength(2);
    expect(state.error).toBeUndefined();
    expect(state.polledAtMs).toBe(Date.now());
    expect(onChange).toHaveBeenCalled();
  });

  it("calls onChange when a call starts and ends, not when it plans the next", async () => {
    fetchList.mockResolvedValue(loadList("list-ok.json"));
    await start();
    expect(onChange.mock.calls.map(([state]) => state.refreshing)).toEqual([
      true,
      false,
    ]);
    expect(poller.getState().nextRunAtMs).toBe(Date.now() + INTERVAL);
  });

  it("asks again after the interval, and not before", async () => {
    fetchList.mockResolvedValue(loadList("list-ok.json"));
    await start();
    expect(fetchList).toHaveBeenCalledTimes(1);
    expect(poller.getState().nextRunAtMs).toBe(Date.now() + INTERVAL);

    await advance(INTERVAL - SECOND);
    expect(fetchList).toHaveBeenCalledTimes(1);

    await advance(SECOND);
    expect(fetchList).toHaveBeenCalledTimes(2);
  });

  it("plans the next call after the last one ends, never overlapping", async () => {
    let finish: (list: CswapList) => void = () => {};
    fetchList.mockImplementation(
      () => new Promise((resolve) => (finish = resolve)),
    );
    poller.start();
    await advance(5 * INTERVAL);
    expect(fetchList).toHaveBeenCalledTimes(1);
    expect(poller.getState().refreshing).toBe(true);

    finish(loadList("list-ok.json"));
    await advance(0);
    expect(poller.getState().refreshing).toBe(false);
    expect(poller.getState().nextRunAtMs).toBe(Date.now() + INTERVAL);
  });

  it("stops polling when stopped", async () => {
    fetchList.mockResolvedValue(loadList("list-ok.json"));
    await start();
    poller.stop();
    await advance(10 * INTERVAL);
    expect(fetchList).toHaveBeenCalledTimes(1);
  });
});

describe("rate limits", () => {
  it("waits until cswap says it will try again", async () => {
    // The rate limited fixture retries at 15:42:00Z; we are at 15:36:00Z
    fetchList.mockResolvedValue(loadList("synthetic-rate-limited.json"));
    await start();
    expect(poller.getState().nextRunAtMs).toBe(
      Date.now() + 6 * 60_000 + 5 * SECOND,
    );
  });

  it("uses the usual interval when the retry time has passed", async () => {
    vi.setSystemTime(new Date("2026-12-09T16:00:00Z"));
    fetchList.mockResolvedValue(loadList("synthetic-rate-limited.json"));
    await start();
    expect(poller.getState().nextRunAtMs).toBe(Date.now() + INTERVAL);
  });
});

describe("failures", () => {
  it("keeps the last list when cswap fails for a moment, and backs off", async () => {
    fetchList.mockResolvedValueOnce(loadList("list-ok.json"));
    await start();

    fetchList.mockRejectedValue(new CswapError("timeout", "slow"));
    await advance(INTERVAL);

    let state = poller.getState();
    expect(state.error).toEqual({ kind: "timeout", message: "slow" });
    expect(state.list?.accounts).toHaveLength(2);
    expect(state.nextRunAtMs).toBe(Date.now() + 30 * SECOND);

    await advance(30 * SECOND);
    state = poller.getState();
    expect(state.nextRunAtMs).toBe(Date.now() + 60 * SECOND);
  });

  it("recovers: the error is cleared and the usual interval is back", async () => {
    fetchList.mockRejectedValueOnce(new CswapError("timeout", "slow"));
    fetchList.mockResolvedValue(loadList("list-ok.json"));
    await start();
    expect(poller.getState().error?.kind).toBe("timeout");

    await advance(30 * SECOND);
    const state = poller.getState();
    expect(state.error).toBeUndefined();
    expect(state.list).toBeDefined();
    expect(state.nextRunAtMs).toBe(Date.now() + INTERVAL);
  });

  it.each(["no-accounts", "not-installed"] as const)(
    "forgets the list on %s, as it is no longer true",
    async (kind) => {
      fetchList.mockResolvedValueOnce(loadList("list-ok.json"));
      await start();
      fetchList.mockRejectedValue(new CswapError(kind, "gone"));
      await advance(INTERVAL);
      expect(poller.getState().list).toBeUndefined();
      expect(poller.getState().error?.kind).toBe(kind);
    },
  );

  it("treats an unexpected error as a failure", async () => {
    fetchList.mockRejectedValue(new Error("surprise"));
    await start();
    expect(poller.getState().error).toEqual({
      kind: "failed",
      message: "surprise",
    });
  });

  it("logs failures", async () => {
    const log = vi.fn();
    poller.stop();
    poller = createPoller({
      fetchList,
      getIntervalMs: () => INTERVAL,
      onChange,
      log,
    });
    fetchList.mockRejectedValue(new CswapError("timeout", "slow"));
    await start();
    expect(log).toHaveBeenCalledWith("cswap failed (timeout): slow");
  });
});

describe("refresh", () => {
  beforeEach(() => {
    fetchList.mockResolvedValue(loadList("list-ok.json"));
  });

  it("shares a call that is already running", async () => {
    await start();
    const first = poller.refresh();
    const second = poller.refresh();
    await advance(0);
    await Promise.all([first, second]);
    expect(fetchList).toHaveBeenCalledTimes(2);
  });

  it("ignores a manual refresh right after a call", async () => {
    await start();
    await poller.refresh({ manual: true });
    expect(fetchList).toHaveBeenCalledTimes(1);
  });

  it("runs a manual refresh after a few seconds", async () => {
    await start();
    await advance(6 * SECOND);
    await poller.refresh({ manual: true });
    expect(fetchList).toHaveBeenCalledTimes(2);
  });

  it("runs a refresh that is not manual at once, and plans the next from it", async () => {
    await start();
    await poller.refresh();
    expect(fetchList).toHaveBeenCalledTimes(2);
    expect(poller.getState().nextRunAtMs).toBe(Date.now() + INTERVAL);
  });
});

describe("focus", () => {
  beforeEach(() => {
    fetchList.mockResolvedValue(loadList("list-ok.json"));
  });

  it("does not ask while the window is not focused", async () => {
    await start();
    poller.setFocused(false);
    await advance(3 * INTERVAL);
    expect(fetchList).toHaveBeenCalledTimes(1);
    expect(poller.getState().nextRunAtMs).toBeUndefined();
  });

  it("asks right away when the window is focused again", async () => {
    await start();
    poller.setFocused(false);
    await advance(INTERVAL);
    poller.setFocused(true);
    await advance(0);
    expect(fetchList).toHaveBeenCalledTimes(2);
    expect(poller.getState().nextRunAtMs).toBe(Date.now() + INTERVAL);
  });

  it("does not ask on focus when the data is recent", async () => {
    await start();
    poller.setFocused(false);
    await advance(10 * SECOND);
    poller.setFocused(true);
    await advance(0);
    expect(fetchList).toHaveBeenCalledTimes(1);
  });
});
