import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addRest,
  clearRest,
  DEFAULT_REST,
  extendedEnd,
  formatClock,
  phaseOf,
  remainingSeconds,
  rest,
  restSecondsFor,
  setRestEffects,
  startRest,
} from "./rest";

describe("rest time math", () => {
  it("counts whole seconds left from the end time, rounding up", () => {
    const end = 100_000;
    expect(remainingSeconds(end, end - 120_000)).toBe(120);
    expect(remainingSeconds(end, end - 59_001)).toBe(60);
    expect(remainingSeconds(end, end - 1)).toBe(1);
    expect(remainingSeconds(end, end)).toBe(0);
    expect(remainingSeconds(end, end + 5_000)).toBe(0); // never negative
  });

  it("adds 30 s to what's left, or from now once it's over", () => {
    expect(extendedEnd(100_000, 90_000)).toBe(130_000);
    expect(extendedEnd(100_000, 110_000)).toBe(140_000);
    expect(extendedEnd(100_000, 90_000, 60)).toBe(160_000);
  });

  it("formats minutes and seconds", () => {
    expect(formatClock(120)).toBe("2:00");
    expect(formatClock(95)).toBe("1:35");
    expect(formatClock(45)).toBe("0:45");
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(-3)).toBe("0:00");
  });

  it("knows idle, running and done", () => {
    expect(phaseOf(null, 5)).toBe("idle");
    expect(phaseOf(10, 5)).toBe("running");
    expect(phaseOf(10, 10)).toBe("done");
  });

  it("uses the account's interval, with a safe default", () => {
    expect(restSecondsFor({ rest_seconds: 90 })).toBe(90);
    expect(restSecondsFor({})).toBe(DEFAULT_REST); // sessions saved before the setting
    expect(restSecondsFor(null)).toBe(DEFAULT_REST);
    expect(restSecondsFor({ rest_seconds: 5 })).toBe(15);
    expect(restSecondsFor({ rest_seconds: 5000 })).toBe(900);
  });
});

describe("the app's timer", () => {
  const effects = { started: vi.fn(), resumed: vi.fn(), done: vi.fn(), stopped: vi.fn() };

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-02T18:00:00Z") });
    setRestEffects(effects);
    Object.values(effects).forEach((f) => f.mockClear());
  });
  afterEach(() => {
    clearRest();
    vi.useRealTimers();
  });

  it("counts down, alerts once when it ends, then clears itself", () => {
    startRest(120);
    expect(effects.started).toHaveBeenCalledOnce();
    expect(phaseOf(rest.endsAt, rest.now)).toBe("running");

    vi.advanceTimersByTime(60_000);
    expect(remainingSeconds(rest.endsAt!, rest.now)).toBe(60);
    expect(effects.done).not.toHaveBeenCalled();

    vi.advanceTimersByTime(60_000);
    expect(phaseOf(rest.endsAt, rest.now)).toBe("done");
    expect(effects.done).toHaveBeenCalledOnce();

    vi.advanceTimersByTime(30_000);
    expect(effects.done).toHaveBeenCalledOnce(); // no repeat alerts

    vi.advanceTimersByTime(30_000); // "Rest done" stays up a minute
    expect(rest.endsAt).toBeNull();
    expect(effects.stopped).toHaveBeenCalled();
  });

  it("is right after the page was asleep (end time, not a counter)", () => {
    startRest(120);
    // Timers don't fire while the phone is locked, but the clock moves on.
    vi.setSystemTime(Date.now() + 100_000);
    vi.advanceTimersByTime(250);
    expect(remainingSeconds(rest.endsAt!, rest.now)).toBe(20);
  });

  it("+30 s extends a running rest and restarts a finished one", () => {
    startRest(60);
    vi.advanceTimersByTime(20_000);
    addRest();
    expect(remainingSeconds(rest.endsAt!, rest.now)).toBe(70);
    expect(rest.total).toBe(90);

    vi.advanceTimersByTime(75_000);
    expect(effects.done).toHaveBeenCalledOnce();
    addRest();
    expect(phaseOf(rest.endsAt, rest.now)).toBe("running");
    expect(remainingSeconds(rest.endsAt!, rest.now)).toBe(30);
    vi.advanceTimersByTime(30_000);
    expect(effects.done).toHaveBeenCalledTimes(2); // the fresh rest alerts again
  });

  it("clear stops it and lets the screen sleep", () => {
    startRest(120);
    clearRest();
    expect(rest.endsAt).toBeNull();
    expect(effects.stopped).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(200_000);
    expect(effects.done).not.toHaveBeenCalled();
  });
});
