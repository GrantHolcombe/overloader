// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { enhanceLanding, showsLanding, SLIDE_MS, startSlideshow, syncLanding } from "./landing";

describe("showsLanding", () => {
  it("is only for a signed-out visitor at /", () => {
    expect(showsLanding("/", false)).toBe(true);
    expect(showsLanding("/", true)).toBe(false);
    expect(showsLanding("/signin", false)).toBe(false);
    expect(showsLanding("/summary", false)).toBe(false);
  });
});

describe("syncLanding", () => {
  afterEach(() => document.documentElement.classList.remove("in-app"));

  it("toggles html.in-app, which index.html's CSS uses to hide one or the other", () => {
    syncLanding(false);
    expect(document.documentElement.classList.contains("in-app")).toBe(true);
    syncLanding(true);
    expect(document.documentElement.classList.contains("in-app")).toBe(false);
  });
});

describe("enhanceLanding", () => {
  const setup = () => {
    document.body.innerHTML = `<div id="landing">
      <a href="/signin" data-app-link>Get started</a>
      <a href="/help/">How it works</a>
      <button data-install><span>Install</span></button>
    </div>`;
    const go = vi.fn();
    const install = vi.fn();
    const undo = enhanceLanding(document.getElementById("landing"), go, install);
    const click = (selector: string, init: MouseEventInit = {}) => {
      const event = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init });
      document.querySelector(selector)!.dispatchEvent(event);
      return event;
    };
    return { go, install, undo, click };
  };

  it("moves to app screens without a reload, and leaves other links alone", () => {
    const { go, click } = setup();
    expect(click("a[data-app-link]").defaultPrevented).toBe(true);
    expect(go).toHaveBeenCalledWith("/signin");
    expect(click('a[href="/help/"]').defaultPrevented).toBe(false);
    expect(go).toHaveBeenCalledTimes(1);
  });

  it("lets a ctrl/cmd-click open a new tab", () => {
    const { go, click } = setup();
    expect(click("a[data-app-link]", { ctrlKey: true }).defaultPrevented).toBe(false);
    expect(click("a[data-app-link]", { metaKey: true }).defaultPrevented).toBe(false);
    expect(go).not.toHaveBeenCalled();
  });

  it("wires the install button, and the cleanup unwires everything", () => {
    const { install, undo, click, go } = setup();
    click("[data-install] span");
    expect(install).toHaveBeenCalledTimes(1);
    undo();
    click("[data-install]");
    click("a[data-app-link]");
    expect(install).toHaveBeenCalledTimes(1);
    expect(go).not.toHaveBeenCalled();
  });

  it("does nothing without a landing page", () => {
    expect(() => enhanceLanding(null, vi.fn(), vi.fn())()).not.toThrow();
  });
});

describe("startSlideshow", () => {
  afterEach(() => vi.useRealTimers());

  const setup = (reducedMotion = false) => {
    vi.useFakeTimers();
    document.body.innerHTML = `<div id="landing"><div data-slides>
      <figure data-slide class="is-active">A</figure>
      <figure data-slide>B</figure>
      <div role="group">
        <button data-slide-to="0" aria-pressed="true">A</button>
        <button data-slide-to="1" aria-pressed="false">B</button>
      </div>
    </div></div>`;
    const undo = startSlideshow(document.getElementById("landing"), { reducedMotion });
    const show = document.querySelector<HTMLElement>("[data-slides]")!;
    const active = () => [...document.querySelectorAll("[data-slide]")].findIndex((s) => s.classList.contains("is-active"));
    const pressed = () => [...document.querySelectorAll("[data-slide-to]")].map((b) => b.getAttribute("aria-pressed"));
    return { undo, show, active, pressed };
  };

  it("shows its buttons and takes turns, wrapping round", () => {
    const { active, pressed } = setup();
    expect(document.querySelector("[role=group]")!.classList.contains("is-ready")).toBe(true);
    expect(active()).toBe(0);
    vi.advanceTimersByTime(SLIDE_MS);
    expect(active()).toBe(1);
    expect(pressed()).toEqual(["false", "true"]);
    expect(document.querySelectorAll("[data-slide]")[0]!.getAttribute("aria-hidden")).toBe("true");
    vi.advanceTimersByTime(SLIDE_MS);
    expect(active()).toBe(0);
  });

  it("a button picks a screen and restarts the wait", () => {
    const { active } = setup();
    vi.advanceTimersByTime(SLIDE_MS - 1000);
    document.querySelector<HTMLElement>('[data-slide-to="1"]')!.click();
    expect(active()).toBe(1);
    vi.advanceTimersByTime(SLIDE_MS - 1000);
    expect(active()).toBe(1);
    vi.advanceTimersByTime(1000);
    expect(active()).toBe(0);
  });

  it("holds still while pointed at or focused, and carries on after", () => {
    const { show, active } = setup();
    show.dispatchEvent(new Event("pointerenter"));
    vi.advanceTimersByTime(SLIDE_MS * 3);
    expect(active()).toBe(0);
    show.dispatchEvent(new Event("pointerleave"));
    vi.advanceTimersByTime(SLIDE_MS);
    expect(active()).toBe(1);
    show.dispatchEvent(new FocusEvent("focusin"));
    vi.advanceTimersByTime(SLIDE_MS * 2);
    expect(active()).toBe(1);
  });

  it("never moves on its own with reduced motion, but the buttons still work", () => {
    const { active } = setup(true);
    vi.advanceTimersByTime(SLIDE_MS * 5);
    expect(active()).toBe(0);
    document.querySelector<HTMLElement>('[data-slide-to="1"]')!.click();
    expect(active()).toBe(1);
  });

  it("stops when cleaned up, and does nothing without a slideshow", () => {
    const { undo, active } = setup();
    undo();
    vi.advanceTimersByTime(SLIDE_MS * 2);
    expect(active()).toBe(0);
    expect(() => startSlideshow(null)()).not.toThrow();
  });
});
