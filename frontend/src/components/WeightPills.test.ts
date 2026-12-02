// @vitest-environment happy-dom
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import WeightPills from "./WeightPills.vue";

describe("WeightPills", () => {
  it("offers each weight, marks the current one, and picks on tap", async () => {
    const w = mount(WeightPills, { props: { values: [95, 135, 185, 225], current: 135, unit: "lb" } });
    const buttons = w.findAll("button");
    expect(buttons.map((b) => b.text())).toEqual(["95", "135", "185", "225"]);
    expect(buttons[1]!.attributes("aria-pressed")).toBe("true");
    expect(buttons[0]!.attributes("aria-label")).toBe("Set weight to 95 lb");
    await buttons[2]!.trigger("click");
    expect(w.emitted("pick")).toEqual([[185]]);
  });

  it("renders nothing when there are no values (off, or bands)", () => {
    expect(mount(WeightPills, { props: { values: [], current: 0, unit: "lb" } }).html()).not.toContain("button");
  });
});
