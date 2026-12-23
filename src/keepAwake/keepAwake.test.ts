import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createKeepAwake } from "@/keepAwake/keepAwake";

const setup = () => {
  const session = { working: true };
  const stop = vi.fn();
  const ended: ((reason: string) => void)[] = [];
  const preventSleep = vi.fn((onEnded: (reason: string) => void) => {
    ended.push(onEnded);
    // A new function each time, like the real one
    return () => {
      stop();
    };
  });
  const onChange = vi.fn();
  const keepAwake = createKeepAwake({
    hasWorkingSession: () => Promise.resolve(session.working),
    preventSleep,
    onChange,
  });
  return { session, stop, ended, preventSleep, onChange, keepAwake };
};

describe("createKeepAwake", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("does nothing until it is turned on", async () => {
    const { keepAwake, preventSleep } = setup();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(preventSleep).not.toHaveBeenCalled();
    expect(keepAwake.getState()).toEqual({ enabled: false, awake: false });
  });

  it("prevents sleep once while a session is working", async () => {
    const { keepAwake, preventSleep, onChange } = setup();
    keepAwake.setEnabled(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(preventSleep).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith({ enabled: true, awake: true });
  });

  it("waits for a session to start working", async () => {
    const { keepAwake, session } = setup();
    session.working = false;
    keepAwake.setEnabled(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(keepAwake.getState()).toEqual({ enabled: true, awake: false });
    session.working = true;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(keepAwake.getState()).toEqual({ enabled: true, awake: true });
  });

  it("allows sleep a minute after the work ended, and stays on", async () => {
    const { keepAwake, session, stop } = setup();
    keepAwake.setEnabled(true);
    await vi.advanceTimersByTimeAsync(0);
    session.working = false;
    await vi.advanceTimersByTimeAsync(50_000);
    expect(stop).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(keepAwake.getState()).toEqual({ enabled: true, awake: false });
  });

  it("allows sleep right away when it is turned off", async () => {
    const { keepAwake, preventSleep, stop } = setup();
    keepAwake.setEnabled(true);
    await vi.advanceTimersByTimeAsync(0);
    keepAwake.setEnabled(false);
    expect(stop).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(preventSleep).toHaveBeenCalledTimes(1);
    expect(keepAwake.getState()).toEqual({ enabled: false, awake: false });
  });

  it("does not prevent sleep when turned off during a check", async () => {
    const { keepAwake, preventSleep } = setup();
    keepAwake.setEnabled(true);
    keepAwake.setEnabled(false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(preventSleep).not.toHaveBeenCalled();
  });

  it("starts again when caffeinate ended by itself", async () => {
    const { keepAwake, ended, preventSleep } = setup();
    keepAwake.setEnabled(true);
    await vi.advanceTimersByTimeAsync(0);
    ended[0]?.("exit 1");
    expect(keepAwake.getState()).toEqual({ enabled: true, awake: false });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(preventSleep).toHaveBeenCalledTimes(2);
  });

  it("allows sleep when disposed", async () => {
    const { keepAwake, stop } = setup();
    keepAwake.setEnabled(true);
    await vi.advanceTimersByTimeAsync(0);
    keepAwake.dispose();
    expect(stop).toHaveBeenCalledTimes(1);
  });
});
