import { describe, expect, it } from "vitest";
import { EXPERIMENTS, resolveVariant } from "./experiments";

describe("resolveVariant", () => {
  it("gives everyone who isn't in beta the default", () => {
    expect(resolveVariant("after-log", null)).toBe("clear-fill");
    expect(resolveVariant("after-log", { beta: false, experiments: { "after-log": "clear" } })).toBe("clear-fill");
  });

  it("uses a beta tester's choice", () => {
    expect(resolveVariant("after-log", { beta: true, experiments: { "after-log": "keep-flash" } })).toBe("keep-flash");
    expect(resolveVariant("weight-pills", { beta: true, experiments: { "weight-pills": "off" } })).toBe("off");
    expect(resolveVariant("rest-autostart", { beta: true, experiments: { "rest-autostart": "on" } })).toBe("on");
    expect(resolveVariant("rest-autostart", null)).toBe("off"); // everyone else starts it by hand
  });

  it("falls back to the default for unknown or retired choices", () => {
    expect(resolveVariant("after-log", { beta: true, experiments: { "after-log": "retired-one" } })).toBe("clear-fill");
    expect(resolveVariant("weight-pills", { beta: true, experiments: {} })).toBe("scaled");
  });

  it("every experiment's default is one of its variants, and ids are API-safe slugs", () => {
    for (const e of EXPERIMENTS) {
      expect(e.variants.map((v) => v.id)).toContain(e.default);
      for (const id of [e.id, ...e.variants.map((v) => v.id)]) expect(id).toMatch(/^[a-z0-9-]{1,40}$/);
    }
  });
});
