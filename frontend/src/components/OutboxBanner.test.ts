// @vitest-environment happy-dom
import { mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { outbox, type QueuedLog } from "../lib/outbox";
import { session } from "../lib/session";
import OutboxBanner from "./OutboxBanner.vue";

vi.mock("../lib/api", () => ({ sendQueued: vi.fn(async () => ({ ok: false, status: 0, message: "offline" })) }));

const item = (n: number): QueuedLog => ({
  client_id: `c${n}`,
  user_id: 1,
  exercise_id: 5,
  unit: "lb",
  body: { weight: 135, reps: 8, sets: 3, performed_at: "2026-12-01T17:00:00Z", client_id: `c${n}` },
});

beforeEach(() => {
  session.user = { id: 1, email: "a@b.c", unit: "lb" };
  outbox.items = [];
  outbox.rejected = [];
  outbox.syncing = false;
});

describe("OutboxBanner", () => {
  it("is hidden when nothing waits", () => {
    expect(mount(OutboxBanner).find(".outbox").exists()).toBe(false);
  });

  it("counts what's saved on the phone, with the right grammar", async () => {
    outbox.items = [item(1)];
    const w = mount(OutboxBanner);
    expect(w.text()).toContain("1 entry saved on this phone.");
    expect(w.text()).toContain("It'll sync");
    outbox.items = [item(1), item(2)];
    await w.vm.$nextTick();
    expect(w.text()).toContain("2 entries saved on this phone.");
    expect(w.text()).toContain("They'll sync");
  });

  it("only counts the signed-in user's entries", () => {
    outbox.items = [{ ...item(1), user_id: 2 }];
    expect(mount(OutboxBanner).find(".outbox").exists()).toBe(false);
  });

  it("reports a refused entry until dismissed", async () => {
    outbox.rejected = [{ item: item(3), message: "No such exercise" }];
    const w = mount(OutboxBanner);
    expect(w.text()).toContain("Couldn't save 135 lb × 8 reps × 3 sets.");
    expect(w.text()).toContain("No such exercise");
    await w.get(".rejected button").trigger("click");
    expect(w.find(".outbox").exists()).toBe(false);
  });
});
