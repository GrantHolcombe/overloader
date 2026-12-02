import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loaderVisible, SHOW_AFTER_MS, track } from "./loading";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const later = <T>(value: T, ms: number) => new Promise<T>((r) => setTimeout(() => r(value), ms));

describe("track", () => {
  it("never shows the loader for a fast load", async () => {
    const done = track(later("ok", SHOW_AFTER_MS - 50));
    await vi.advanceTimersByTimeAsync(SHOW_AFTER_MS - 50);
    expect(await done).toBe("ok");
    await vi.advanceTimersByTimeAsync(500);
    expect(loaderVisible.value).toBe(false);
  });

  it("shows it once a load is slow, until every load is done", async () => {
    const a = track(later(1, 1000));
    const b = track(later(2, 2000));
    await vi.advanceTimersByTimeAsync(SHOW_AFTER_MS + 1);
    expect(loaderVisible.value).toBe(true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await a).toBe(1);
    expect(loaderVisible.value).toBe(true); // b still running
    await vi.advanceTimersByTimeAsync(1000);
    expect(await b).toBe(2);
    expect(loaderVisible.value).toBe(false);
  });

  it("hides it when a load fails, and passes the error on", async () => {
    const failing = track(later(null, 1000).then(() => Promise.reject(new Error("offline"))));
    const caught = failing.catch((e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(SHOW_AFTER_MS + 1);
    expect(loaderVisible.value).toBe(true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await caught).toBe("offline");
    expect(loaderVisible.value).toBe(false);
  });
});
