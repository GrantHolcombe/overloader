import { execFileSync } from "node:child_process";
import type { Page } from "@playwright/test";
import { apiEnv, backend, python } from "../playwright.config";
import { expect, test } from "./fixtures";

/** Opts a user into beta with the real owner command (python -m app.beta add). */
function makeBeta(email: string) {
  execFileSync(python, ["-m", "app.beta", "add", email], { cwd: backend, env: { ...process.env, ...apiEnv } });
}

async function chooseVariant(page: Page, experiment: string, variant: string) {
  await page.goto("/settings");
  const group = page.getByRole("group", { name: experiment });
  // Wait for the choice to be saved on the account before moving on.
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/me") && r.request().method() === "PATCH");
  await group.getByRole("radio", { name: new RegExp(`^${variant}`) }).check();
  await saved;
  await expect(group.getByRole("radio", { name: new RegExp(`^${variant}`) })).toBeChecked();
}

async function openExercise(page: Page, name: string) {
  await page.goto("/");
  await page.getByLabel("Find an exercise").fill(name);
  await page.getByRole("link", { name: new RegExp(`^${name}`) }).first().click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

test("only beta testers see the Beta section", async ({ page, signIn }) => {
  const email = await signIn();
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: /Beta/ })).toHaveCount(0);

  makeBeta(email);
  await page.reload(); // the app refreshes the account on start
  await expect(page.getByRole("heading", { name: /Beta/ })).toBeVisible();
  await expect(page.getByRole("group", { name: "After logging" }).getByRole("radio", { checked: true })).toHaveAccessibleName(/Fill from last/);
});

test("after logging: confirmation card, then keep values with a big Logged ✓", async ({ page, signIn }) => {
  makeBeta(await signIn());

  await chooseVariant(page, "After logging", "Confirmation card");
  await openExercise(page, "Bench Press");
  await page.getByLabel("Weight (lb)", { exact: true }).fill("135");
  await page.getByRole("button", { name: "Log it" }).click();
  await expect(page.getByRole("button", { name: "Log another" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Just logged" })).toContainText("135 lb × 8 reps × 3 sets");
  await expect(page.getByRole("button", { name: "Log it" })).toBeHidden(); // the form folded away
  await page.getByRole("button", { name: "Log another" }).click();
  await expect(page.getByLabel("Weight (lb)", { exact: true })).toHaveValue("135");

  await chooseVariant(page, "After logging", "Keep values");
  await openExercise(page, "Bench Press");
  await page.getByLabel("Weight (lb)", { exact: true }).fill("140");
  await page.getByRole("button", { name: "Log it" }).click();
  await expect(page.getByRole("button", { name: "Logged ✓" })).toBeVisible();
  await expect(page.getByLabel("Weight (lb)", { exact: true })).toHaveValue("140"); // kept
});

test("quick-pick weights: scaled to the exercise, fixed, or off", async ({ page, signIn }) => {
  makeBeta(await signIn());
  // Default (scaled), no history yet: a starting range for a barbell leg lift.
  await openExercise(page, "Back Squat");
  const pills = page.getByRole("group", { name: "Quick-pick weight" });
  await expect(pills.getByRole("button")).toHaveText(["95", "135", "185", "225"]);
  await pills.getByRole("button", { name: "Set weight to 135 lb" }).click();
  await expect(page.getByLabel("Weight (lb)", { exact: true })).toHaveValue("135");
  await page.getByRole("button", { name: "Log it" }).click();
  // With history, they center on what you lift.
  await expect(pills.getByRole("button")).toHaveText(["125", "130", "135", "140"]);

  await chooseVariant(page, "Quick-pick weights", "Fixed");
  await openExercise(page, "Back Squat");
  await expect(page.getByRole("group", { name: "Quick-pick weight" }).getByRole("button")).toHaveText(["25", "50", "75", "100"]);

  await chooseVariant(page, "Quick-pick weights", "Off");
  await openExercise(page, "Back Squat");
  await expect(page.getByRole("group", { name: "Quick-pick weight" })).toHaveCount(0);
});

test("a slow page load shows the full-screen loader, then the page", async ({ page, signIn }) => {
  await signIn();
  // Hold the routines list for a second: longer than the loader's 300 ms threshold.
  await page.route("**/api/routines", async (route) => {
    await new Promise((r) => setTimeout(r, 1000));
    await route.continue();
  });
  await page.getByRole("link", { name: "Routines" }).click();
  await expect(page.getByRole("status", { name: "Loading" })).toBeVisible();
  await expect(page.getByRole("status", { name: "Loading" })).toBeHidden();
  await expect(page.getByRole("link", { name: "+ New routine" })).toBeVisible();
});
