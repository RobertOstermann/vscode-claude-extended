import { spawn } from "child_process";

import { MINUTE_MS } from "@/common/time";
import type { KeepAwakeState } from "@/dashboard/protocol";

/**
 * Keeps a Mac awake while Claude Code is working, with the `caffeinate` command
 * of macOS. It only prevents idle sleep: the screen can still turn off, and
 * closing the lid still puts the Mac to sleep. This does not import `vscode`.
 */

/** How often the sessions are checked while this is on. */
const CHECK_INTERVAL_MS = 10_000;

/** A short pause between two tasks does not let the Mac sleep. */
const RELEASE_AFTER_MS = MINUTE_MS;

/** Starts to prevent sleep, and gives the function that ends it. */
export type PreventSleep = (onEnded: (reason: string) => void) => () => void;

const runCaffeinate: PreventSleep = (onEnded) => {
  const child = spawn(
    "/usr/bin/caffeinate",
    // `-w` ends it together with this process, also after a crash
    ["-i", "-w", String(process.pid)],
    { stdio: "ignore" },
  );
  child.once("error", (error) => onEnded(error.message));
  child.once("exit", (code, signal) => onEnded(`exit ${code ?? signal}`));
  return () => {
    child.kill();
  };
};

/** Options for keep awake. */
export type KeepAwakeOptions = {
  hasWorkingSession: () => Promise<boolean>;
  onChange: (state: KeepAwakeState) => void;
  log?: (message: string) => void;
  preventSleep?: PreventSleep;
};

export type KeepAwake = {
  getState: () => KeepAwakeState;
  setEnabled: (enabled: boolean) => void;
  dispose: () => void;
};

export const createKeepAwake = (options: KeepAwakeOptions): KeepAwake => {
  const preventSleep = options.preventSleep ?? runCaffeinate;
  let timer: NodeJS.Timeout | undefined;
  let release: (() => void) | undefined;
  let lastWorkingAtMs = 0;

  const getState = (): KeepAwakeState => ({
    enabled: timer !== undefined,
    awake: release !== undefined,
  });

  const hold = (): void => {
    if (release) return;
    const stop = preventSleep((reason) => {
      // It was already released, so this end is expected
      if (release !== stop) return;
      release = undefined;
      options.log?.(`caffeinate ended (${reason}).`);
      options.onChange(getState());
    });
    release = stop;
    options.log?.("Claude Code is working: keeping the Mac awake.");
    options.onChange(getState());
  };

  const letSleep = (): void => {
    if (!release) return;
    const stop = release;
    release = undefined;
    stop();
    options.log?.("No longer keeping the Mac awake.");
  };

  const check = async (): Promise<void> => {
    const startedFor = timer;
    const working = await options.hasWorkingSession().catch(() => false);
    // It was turned off (or off and on) during the check
    if (!timer || timer !== startedFor) return;
    if (working) {
      lastWorkingAtMs = Date.now();
      hold();
    } else if (release && Date.now() - lastWorkingAtMs >= RELEASE_AFTER_MS) {
      letSleep();
      options.onChange(getState());
    }
  };

  const turnOff = (): void => {
    clearInterval(timer);
    timer = undefined;
    letSleep();
  };

  return {
    getState,
    setEnabled: (enabled) => {
      if (enabled === getState().enabled) return;
      if (enabled) {
        timer = setInterval(() => void check(), CHECK_INTERVAL_MS);
        void check();
      } else {
        turnOff();
      }
      options.onChange(getState());
    },
    dispose: turnOff,
  };
};
