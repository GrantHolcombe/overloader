// @vitest-environment happy-dom
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import type { SetValues } from "../lib/lifting";
import SetsEditor from "./SetsEditor.vue";

function editor(sets: SetValues[]) {
  const wrapper = mount(SetsEditor, {
    props: {
      unit: "lb" as const,
      idPrefix: "t",
      modelValue: sets,
      "onUpdate:modelValue": (v: SetValues[]) => wrapper.setProps({ modelValue: v }),
    },
  });
  return wrapper;
}
const rows = (w: ReturnType<typeof editor>) => w.props("modelValue") as SetValues[];

describe("SetsEditor", () => {
  it("adds a set as a copy of the last one", async () => {
    const w = editor([{ weight: 135, reps: 8 }, { weight: 155, reps: 5 }]);
    await w.get("button.add").trigger("click");
    expect(rows(w)).toEqual([
      { weight: 135, reps: 8 },
      { weight: 155, reps: 5 },
      { weight: 155, reps: 5 },
    ]);
  });

  it("edits one set's weight and reps", async () => {
    const w = editor([{ weight: 135, reps: 8 }, { weight: 135, reps: 8 }]);
    await w.get('input[aria-label="Set 2 Weight (lb)"]').setValue("145");
    await w.get('input[aria-label="Set 2 reps"]').setValue("6");
    expect(rows(w)).toEqual([
      { weight: 135, reps: 8 },
      { weight: 145, reps: 6 },
    ]);
  });

  it("removes a set but never the last one", async () => {
    const w = editor([{ weight: 100, reps: 5 }, { weight: 110, reps: 5 }]);
    await w.get('button[aria-label="Remove set 1"]').trigger("click");
    expect(rows(w)).toEqual([{ weight: 110, reps: 5 }]);
    expect(w.get('button[aria-label="Remove set 1"]').attributes("disabled")).toBeDefined();
  });

  it("ignores an empty field while typing", async () => {
    const w = editor([{ weight: 100, reps: 5 }]);
    await w.get('input[aria-label="Set 1 reps"]').setValue("");
    expect(rows(w)).toEqual([{ weight: 100, reps: 5 }]);
  });
});
