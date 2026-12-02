// @vitest-environment happy-dom
import { flushPromises, mount, RouterLinkStub } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { shiftDay, today } from "../lib/lifting";
import MuscleHeatCard from "./MuscleHeatCard.vue";

const logsBetween = vi.fn();
vi.mock("../lib/api", () => ({ api: { logsBetween: (...a: unknown[]) => logsBetween(...a) } }));

const noon = (daysAgo: number) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(12, 0, 0, 0);
  return d.toISOString();
};
const entry = (group: string, daysAgo: number) => ({
  id: Math.random(),
  exercise_id: 1,
  weight: 100,
  unit: "lb",
  reps: 5,
  sets: 3,
  set_details: [],
  performed_at: noon(daysAgo),
  exercise: { id: 1, name: group, muscle_group: group },
});

async function card(asOf = today()) {
  const w = mount(MuscleHeatCard, { props: { asOf }, global: { stubs: { RouterLink: RouterLinkStub } } });
  await flushPromises();
  return w;
}

beforeEach(() => {
  localStorage.clear();
  logsBetween.mockReset();
});

describe("MuscleHeatCard", () => {
  it("lists every group by recency, in words", async () => {
    logsBetween.mockResolvedValue([entry("Chest", 0), entry("Legs", 2)]);
    const w = await card();
    const rows = w.findAll(".groups li").map((li) => li.text());
    expect(rows[0]).toContain("Chest");
    expect(rows[0]).toContain("Today");
    expect(rows[1]).toContain("2 days ago");
    expect(rows).toHaveLength(6);
    expect(w.find(".body-map").exists()).toBe(true);
  });

  it("hides only the map, keeps the list, and remembers it", async () => {
    logsBetween.mockResolvedValue([entry("Arms", 1)]);
    const w = await card();
    await w.get("button.toggle").trigger("click");
    expect(w.find(".body-map").exists()).toBe(false);
    expect(w.findAll(".groups li")).toHaveLength(6);
    expect(w.get("button.toggle").attributes("aria-label")).toBe("Show body map");
    expect(w.get("button.toggle").attributes("aria-pressed")).toBe("false");

    const again = await card();
    expect(again.find(".body-map").exists()).toBe(false);
  });

  it("measures from a past day, in past-tense words", async () => {
    logsBetween.mockResolvedValue([entry("Back", 3), entry("Legs", 4)]);
    const w = await card(shiftDay(today(), -2)); // as of two days ago
    expect(w.get("h2").text()).toContain("as of");
    const rows = w.findAll(".groups li").map((li) => li.text());
    expect(rows[0]).toContain("Back");
    expect(rows[0]).toContain("Day before");
    expect(rows[1]).toContain("2 days before");
    // It asked for the five days up to that day, not up to today.
    const [, end] = logsBetween.mock.calls[0] as [string, string];
    expect(new Date(end).getTime()).toBeLessThan(Date.now());
  });

  it("doesn't show at all with nothing recent or no connection", async () => {
    logsBetween.mockResolvedValue([]);
    expect((await card()).find("section").exists()).toBe(false);
    logsBetween.mockRejectedValue(new Error("offline"));
    expect((await card()).find("section").exists()).toBe(false);
  });
});
