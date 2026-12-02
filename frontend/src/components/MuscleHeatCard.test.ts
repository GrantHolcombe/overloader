// @vitest-environment happy-dom
import { mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it } from "vitest";
import type { SummaryEntry } from "../lib/summary";
import MuscleHeatCard from "./MuscleHeatCard.vue";

let id = 0;
const entry = (group: string, sets: number): SummaryEntry => ({
  id: ++id,
  exercise_id: 1,
  weight: 100,
  unit: "lb",
  reps: 5,
  sets,
  set_details: [],
  performed_at: "2026-12-01T17:00:00Z",
  exercise: { id: 1, name: group, muscle_group: group },
});
const card = (entries: SummaryEntry[]) => mount(MuscleHeatCard, { props: { entries } });

beforeEach(() => localStorage.clear());

describe("MuscleHeatCard", () => {
  it("shows the load of exactly the entries it's given, most sets first", () => {
    const w = card([entry("Chest", 6), entry("Legs", 3)]);
    const rows = w.findAll(".groups li").map((li) => li.text());
    expect(rows[0]).toContain("Chest");
    expect(rows[0]).toContain("6 sets");
    expect(rows[1]).toContain("3 sets");
    expect(rows.at(-1)).toContain("Not trained");
    expect(rows).toHaveLength(6);
    expect(w.find(".body-map").exists()).toBe(true);
  });

  it("follows its entries when the summary changes (another week)", async () => {
    const w = card([entry("Chest", 6)]);
    await w.setProps({ entries: [entry("Back", 2)] });
    expect(w.findAll(".groups li")[0]!.text()).toContain("Back");
    expect(w.text()).not.toContain("6 sets");
  });

  it("hides only the map, keeps the list, and remembers it", async () => {
    const w = card([entry("Arms", 3)]);
    await w.get("button.toggle").trigger("click");
    expect(w.find(".body-map").exists()).toBe(false);
    expect(w.findAll(".groups li")).toHaveLength(6);
    expect(w.get("button.toggle").attributes("aria-label")).toBe("Show body map");
    expect(w.get("button.toggle").attributes("aria-pressed")).toBe("false");
    expect(card([entry("Arms", 3)]).find(".body-map").exists()).toBe(false);
  });

  it("doesn't show for a summary with nothing in it", () => {
    expect(card([]).find("section").exists()).toBe(false);
  });
});
