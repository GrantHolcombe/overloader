// @vitest-environment happy-dom
import { mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearRest, setRestEffects } from "../lib/rest";
import { session } from "../lib/session";
import RestTimer from "./RestTimer.vue";

const effects = { started: vi.fn(), resumed: vi.fn(), done: vi.fn(), stopped: vi.fn() };

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-02T18:00:00Z") });
  setRestEffects(effects);
  Object.values(effects).forEach((f) => f.mockClear());
  session.user = { id: 1, email: "a@b.c", unit: "lb", rest_seconds: 90 };
});
afterEach(() => {
  clearRest();
  vi.useRealTimers();
});

describe("RestTimer on the logging form", () => {
  it("starts from the Settings interval, counts down, and adds or clears", async () => {
    const w = mount(RestTimer);
    const start = w.get("button");
    expect(start.text()).toBe("Rest 1:30");

    await start.trigger("click");
    expect(effects.started).toHaveBeenCalledOnce();
    expect(w.get("[role=timer]").text()).toContain("1:30");

    await vi.advanceTimersByTimeAsync(30_000);
    expect(w.get("[role=timer]").text()).toContain("1:00");

    await w.get("button[aria-label='Add 30 seconds']").trigger("click");
    expect(w.get("[role=timer]").text()).toContain("1:30");

    await w.get("button[aria-label='Clear the rest timer']").trigger("click");
    expect(w.get("button").text()).toBe("Rest 1:30");
    expect(effects.stopped).toHaveBeenCalled();
  });

  it("says Rest done when it ends, once", async () => {
    const w = mount(RestTimer);
    await w.get("button").trigger("click");
    await vi.advanceTimersByTimeAsync(90_000);
    expect(w.text()).toContain("Rest done");
    expect(w.find("[role=timer]").exists()).toBe(false);
    expect(w.get("[aria-live=polite]").text()).toBe("Rest done");
    expect(effects.done).toHaveBeenCalledOnce();
  });
});

describe("RestTimer as a pill", () => {
  it("only shows while a rest is running or just done", async () => {
    const w = mount(RestTimer, { props: { pill: true } });
    expect(w.find(".rest").exists()).toBe(false);

    const form = mount(RestTimer);
    await form.get("button").trigger("click");
    expect(w.find(".rest.pill").exists()).toBe(true); // one shared timer
    expect(w.get("[role=timer]").text()).toContain("1:30");

    await w.get("button[aria-label='Clear the rest timer']").trigger("click");
    expect(w.find(".rest").exists()).toBe(false);
  });
});
