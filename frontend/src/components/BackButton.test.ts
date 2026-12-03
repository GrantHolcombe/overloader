// @vitest-environment happy-dom
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { createRouter, createWebHistory, type RouteRecordRaw } from "vue-router";
import { routes } from "../routes";
import BackButton from "./BackButton.vue";

const Stub = { template: "<div />" };

async function setup(...visits: string[]) {
  const router = createRouter({
    history: createWebHistory(), // memory history keeps no history.state, which Back reads
    routes: routes.map((r) => ("component" in r ? { ...r, component: Stub } : r)) as RouteRecordRaw[],
  });
  for (const path of visits) await router.push(path);
  const w = mount(BackButton, { props: { label: "Back to logging" }, global: { plugins: [router] } });
  const back = async () => {
    const moved = new Promise<void>((done) => router.afterEach(() => done()));
    await w.get("button").trigger("click");
    await moved;
    return router.currentRoute.value.fullPath;
  };
  return { w, back };
}

describe("BackButton", () => {
  it("chart → exercise → the day you came from, not the chart again", async () => {
    const { w, back } = await setup("/?day=2026-12-01", "/exercise/1", "/exercise/1/progress");
    expect(w.get("button").attributes("aria-label")).toBe("Back to logging");
    expect(await back()).toBe("/exercise/1");
    expect(await back()).toBe("/?day=2026-12-01");
  });

  it("the old loop: the exercise opened again after its chart goes home", async () => {
    const { back } = await setup("/", "/exercise/1", "/exercise/1/progress", "/exercise/1");
    expect(await back()).toBe("/");
  });

  it("a chart opened directly goes to its exercise", async () => {
    const { back } = await setup("/exercise/1/progress");
    expect(await back()).toBe("/exercise/1");
    expect(await back()).toBe("/");
  });
});
