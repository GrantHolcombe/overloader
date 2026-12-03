// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { enhanceLanding, showsLanding, syncLanding } from "./landing";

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
