// @vitest-environment happy-dom
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import type { LogEntry } from "../lib/lifting";
import EditEntryDialog from "./EditEntryDialog.vue";

const run: LogEntry = {
  id: 9,
  exercise_id: 7,
  weight: null,
  unit: "lb",
  reps: null,
  sets: null,
  duration_seconds: 750, // 12 min 30 s
  set_details: [],
  performed_at: "2026-11-23T18:00:00",
};

const mountWith = (entry: LogEntry) =>
  mount(EditEntryDialog, { props: { entry }, attachTo: document.body, global: { stubs: { teleport: true } } });

describe("EditEntryDialog with a cardio entry", () => {
  it("edits minutes only, and keeps the exact seconds when they're untouched", async () => {
    const w = mountWith(run);
    expect(w.text()).not.toContain("Per set");
    expect(w.find('[aria-label="How this entry was logged"]').exists()).toBe(false);
    const minutes = w.get<HTMLInputElement>("input[type=number]");
    expect(minutes.element.value).toBe("13");

    await w.get("form").trigger("submit");
    expect(w.emitted("save")![0]![0]).toMatchObject({ duration_seconds: 750 });

    await minutes.setValue("20");
    await w.get("form").trigger("submit");
    expect(w.emitted("save")![1]![0]).toMatchObject({ duration_seconds: 1200 });
    w.unmount();
  });

  it("a lift still edits weight, reps and sets", () => {
    const w = mountWith({ ...run, weight: 135, reps: 8, sets: 3, duration_seconds: null });
    expect(w.text()).toContain("Per set");
    expect(w.findAll("input[type=number]")).toHaveLength(3);
    w.unmount();
  });
});
