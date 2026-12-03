import { describe, expect, it } from "vitest";
import { ApiError } from "./api";
import {
  askPro,
  closeUpgrade,
  hasPro,
  needsPro,
  planSummary,
  price,
  renewalNote,
  showsPlan,
  upgrade,
  YEARLY_SAVING,
} from "./pro";
import type { User } from "./session";

const user = (extra: Partial<User> = {}): User => ({ id: 1, email: "a@example.com", unit: "lb", ...extra });

describe("prices", () => {
  it("match Stripe's and say what yearly saves", () => {
    expect(price("month")).toBe("$2.99/month");
    expect(price("year")).toBe("$24/year");
    expect(YEARLY_SAVING).toBe(33); // $24 vs 12 × $2.99 = $35.88
  });

  it("disclose auto-renewal and how to cancel next to Subscribe", () => {
    const note = renewalNote("year");
    expect(note).toContain("Renews automatically every year at $24 until you cancel.");
    expect(note).toContain("No minimum term.");
    expect(note).toContain("Settings > Manage subscription");
    expect(renewalNote("month")).toContain("every month at $2.99 until you cancel");
  });
});

describe("hasPro", () => {
  it("follows the API's pro flag", () => {
    expect(hasPro(user({ pro: true }))).toBe(true);
    expect(hasPro(user({ pro: false }))).toBe(false);
  });

  it("treats a session saved before plans existed as open, like the API before billing", () => {
    expect(hasPro(user())).toBe(true);
    expect(hasPro(null)).toBe(true);
  });
});

describe("showsPlan", () => {
  it("only once billing is open to the account, or it has a plan", () => {
    expect(showsPlan(user({ billing_enabled: false }))).toBe(false);
    expect(showsPlan(user())).toBe(false);
    expect(showsPlan(user({ billing_enabled: true }))).toBe(true);
    expect(showsPlan(user({ plan: "pro", plan_source: "comp" }))).toBe(true);
    expect(showsPlan(user({ plan: "free", plan_source: "stripe" }))).toBe(true); // lapsed
  });
});

describe("planSummary", () => {
  const renews = "2030-03-17T12:00:00Z";

  it("free", () => {
    expect(planSummary(user({ plan: "free" })).title).toBe("Free");
  });

  it("comped", () => {
    expect(planSummary(user({ plan: "pro", plan_source: "comp" })).detail).toMatch(/Complimentary/);
  });

  it("renewing, ending, and a failed payment", () => {
    const pro = { plan: "pro" as const, plan_source: "stripe" as const, plan_renews_at: renews };
    const yearly = planSummary(user({ ...pro, plan_interval: "year", plan_status: "active" }));
    expect(yearly.detail).toMatch(/^Yearly, renews .*2030/);
    const ending = planSummary(user({ ...pro, plan_status: "active", plan_cancel_at_period_end: true }));
    expect(ending.detail).toMatch(/^Ends .*2030\. It won't renew\.$/);
    const pastDue = planSummary(user({ ...pro, plan_status: "past_due" }));
    expect(pastDue.warn).toBe(true);
    expect(pastDue.detail).toMatch(/Update your card/);
  });
});

describe("needsPro and the upgrade prompt", () => {
  it("recognizes the API's 402 only", () => {
    expect(needsPro(new ApiError(402, "Routines are part of Pro."))).toBe(true);
    expect(needsPro(new ApiError(403, "Forbidden"))).toBe(false);
    expect(needsPro(new Error("x"))).toBe(false);
  });

  it("opens with the feature that was tapped", () => {
    askPro("Routines");
    expect(upgrade.feature).toBe("Routines");
    closeUpgrade();
    expect(upgrade.feature).toBeNull();
  });
});
