import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

// Playwright's clock (page.clock) fast-forwards the countdown instead of waiting minutes.

async function openExercise(page: Page, name: string) {
  await page.goto("/");
  await page.getByLabel("Find an exercise").fill(name);
  await page.getByRole("link", { name: new RegExp(`^${name}`) }).first().click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

test("rest timer: interval from Settings, +30 s, follows you to other screens", async ({ page, signIn }) => {
  await page.clock.install();
  await signIn();

  await page.goto("/settings");
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/me") && r.request().method() === "PATCH");
  await page.getByRole("button", { name: "1:30, muscle size" }).click();
  await saved;
  await expect(page.getByRole("button", { name: "1:30, muscle size" })).toHaveAttribute("aria-pressed", "true");

  await openExercise(page, "Bench Press");
  const timer = page.getByRole("group", { name: "Rest timer" });
  await timer.getByRole("button", { name: "Rest 1:30" }).click();
  await expect(timer.getByRole("timer")).toHaveText(/1:(30|29)/);

  await page.clock.fastForward("00:30");
  await expect(timer.getByRole("timer")).toHaveText(/1:00|0:59/);
  await timer.getByRole("button", { name: "Add 30 seconds" }).click();
  await expect(timer.getByRole("timer")).toHaveText(/1:(30|29)/);

  // Leaving the exercise: the same countdown is a pill at the top of the next screen.
  await page.goto("/");
  const pill = page.getByRole("group", { name: "Rest timer" });
  await expect(pill.getByRole("timer")).toBeVisible();

  await page.clock.fastForward("01:31");
  await expect(pill).toContainText("Rest done");
  await pill.getByRole("button", { name: "Clear the rest timer" }).click();
  await expect(pill).toHaveCount(0);
});

test("logging a set leaves the rest timer for the Rest button", async ({ page, signIn }) => {
  await signIn();
  await openExercise(page, "Bench Press");
  await page.getByLabel("Weight (lb)", { exact: true }).fill("135");
  await page.getByRole("button", { name: "Log it" }).click();
  await expect(page.getByRole("status")).toHaveText("Logged");
  await expect(page.getByRole("button", { name: "Rest 2:00" })).toBeVisible();
  await expect(page.getByRole("timer")).toHaveCount(0);
});
