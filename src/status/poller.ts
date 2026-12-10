import { toErrorMessage } from "@/common/errors";
import { getActiveAccount } from "@/cswap/accounts";
import { CswapError } from "@/cswap/errors";
import type { CswapErrorKind, CswapList } from "@/cswap/types";
import { getFailureDelayMs, getSuccessDelayMs } from "@/status/backoff";

/** What the poller knows. The status bar draws from this. */
export type PollerState = {
  /** `loading` until the first call has finished. */
  phase: "loading" | "ready";
  /** The last list we got. Kept after a transient failure. */
  list: CswapList | undefined;
  /** When `list` was read, in epoch milliseconds. */
  polledAtMs: number | undefined;
  /** The latest failure, until a call succeeds. */
  error: { kind: CswapErrorKind; message: string } | undefined;
  /**
   * When the next call is planned, if one is. Nothing shows it, so a change to
   * it alone does not call `onChange`.
   */
  nextRunAtMs: number | undefined;
  refreshing: boolean;
};

/** The state before the first call. */
export const INITIAL_POLLER_STATE: PollerState = {
  phase: "loading",
  list: undefined,
  polledAtMs: undefined,
  error: undefined,
  nextRunAtMs: undefined,
  refreshing: false,
};

/** Options for the poller. */
export type PollerOptions = {
  fetchList: () => Promise<CswapList>;
  /**
   * What to show after `fetchList` failed. It gets the list that would be kept,
   * and returning undefined keeps it.
   */
  fetchFallbackList?: (
    previous: CswapList | undefined,
  ) => Promise<CswapList | undefined>;
  getIntervalMs: () => number;
  /**
   * Called when a call starts and when it ends: twice for every call, with
   * `refreshing` true and then false.
   */
  onChange: (state: PollerState) => void;
  log?: (message: string) => void;
  now?: () => number;
  random?: () => number;
};

/** The poller. */
export type Poller = {
  start: () => void;
  stop: () => void;
  /**
   * Refreshes now. A manual refresh within a few seconds of the last call is
   * ignored, so it cannot be used to hammer cswap.
   */
  refresh: (options?: { manual?: boolean }) => Promise<void>;
  /** Tell the poller whether the window is focused. It pauses when it is not. */
  setFocused: (focused: boolean) => void;
  getState: () => PollerState;
};

const MIN_MANUAL_GAP_MS = 5_000;

/** Errors that mean the list we had is no longer true. */
const clearsList = (kind: CswapErrorKind): boolean =>
  kind === "no-accounts" || kind === "not-installed";

/**
 * Calls cswap on a schedule. One call at a time. The next call is planned after
 * the last one ends (not on a fixed timer), from cswap's `usageRetryAt` or the
 * failure backoff. Pauses while the window is not focused.
 */
export const createPoller = (options: PollerOptions): Poller => {
  const now = options.now ?? Date.now;
  let state = INITIAL_POLLER_STATE;
  let timer: NodeJS.Timeout | undefined;
  let running: Promise<void> | undefined;
  let failures = 0;
  let lastStartedAtMs = 0;
  let started = false;
  let focused = true;
  let missedWhileUnfocused = false;

  const update = (patch: Partial<PollerState>, notify = true): void => {
    state = { ...state, ...patch };
    if (notify) options.onChange(state);
  };

  const getNextDelayMs = (): number => {
    if (state.error) return getFailureDelayMs(failures, options.random);
    const active = state.list && getActiveAccount(state.list);
    return getSuccessDelayMs({
      intervalMs: options.getIntervalMs(),
      retryAt: active?.usageRetryAt,
      nowMs: now(),
    });
  };

  const schedule = (): void => {
    clearTimeout(timer);
    if (!started) return;
    const delay = getNextDelayMs();
    update({ nextRunAtMs: now() + delay }, false);
    timer = setTimeout(() => {
      timer = undefined;
      if (!focused) {
        missedWhileUnfocused = true;
        update({ nextRunAtMs: undefined }, false);
        return;
      }
      void run();
    }, delay);
  };

  const run = (): Promise<void> => {
    if (running) return running;
    lastStartedAtMs = now();
    update({ refreshing: true });
    running = (async () => {
      try {
        const list = await options.fetchList();
        failures = 0;
        update({
          phase: "ready",
          list,
          polledAtMs: now(),
          error: undefined,
          refreshing: false,
        });
      } catch (error) {
        failures += 1;
        const kind = error instanceof CswapError ? error.kind : "failed";
        const message = toErrorMessage(error);
        options.log?.(`cswap failed (${kind}): ${message}`);
        const kept = clearsList(kind) ? undefined : state.list;
        // A failing fallback must not hide the failure of cswap
        const fallback = await options
          .fetchFallbackList?.(kept)
          .catch(() => undefined);
        update({
          phase: "ready",
          list: fallback ?? kept,
          polledAtMs: kept ? state.polledAtMs : fallback && now(),
          error: { kind, message },
          refreshing: false,
        });
      } finally {
        running = undefined;
        schedule();
      }
    })();
    return running;
  };

  return {
    start: () => {
      started = true;
      void run();
    },
    stop: () => {
      started = false;
      clearTimeout(timer);
      timer = undefined;
    },
    refresh: (refreshOptions) => {
      if (running) return running;
      if (
        refreshOptions?.manual &&
        now() - lastStartedAtMs < MIN_MANUAL_GAP_MS
      ) {
        return Promise.resolve();
      }
      clearTimeout(timer);
      return run();
    },
    setFocused: (value) => {
      focused = value;
      if (!value || !started || running) return;
      const dueByAge = now() - lastStartedAtMs >= options.getIntervalMs();
      if (missedWhileUnfocused || dueByAge) {
        missedWhileUnfocused = false;
        clearTimeout(timer);
        void run();
      }
    },
    getState: () => state,
  };
};
