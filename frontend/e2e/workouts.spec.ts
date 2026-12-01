import { expect, test } from "./fixtures";

test("build a routine, start it, and log through it in order", async ({ page, signIn }) => {
  await signIn();
  await page.getByRole("link", { name: "Routines" }).click();
  await page.getByRole("link", { name: "+ New routine" }).click();

  await page.getByLabel("Name").fill("Day 1");
  const search = page.getByLabel("Add an exercise");
  for (const name of ["Back Squat", "Bench Press"]) {
    await search.fill(name);
    await search.press("Enter"); // adds the top match
  }
  await expect(page.getByRole("listitem").filter({ hasText: "Back Squat" })).toBeVisible();
  await page.getByRole("button", { name: "Save routine" }).click();

  await expect(page.getByText("Back Squat · Bench Press")).toBeVisible();
  await page.getByRole("button", { name: "Start" }).click();

  // The workout page leads with the first exercise.
  await expect(page.getByRole("heading", { name: "Day 1" })).toBeVisible();
  await page.getByRole("link", { name: "Next: Back Squat" }).click();
  await page.getByLabel("Weight (lb)", { exact: true }).fill("185");
  await page.getByRole("button", { name: "Log it" }).click();

  // Logged into the workout, and the banner points at the next one.
  await page.getByRole("link", { name: "Next: Bench Press ›" }).click();
  await page.getByLabel("Weight (lb)", { exact: true }).fill("135");
  await page.getByRole("button", { name: "Log it" }).click();
  await page.getByRole("link", { name: "Done · see workout ›" }).click();

  await expect(page.getByText("Routine done. Nice work.")).toBeVisible();
  const summary = page.getByRole("region", { name: "Workout summary" });
  await expect(summary).toContainText("Sets");
  await expect(summary).toContainText("6");
});

test("group a day's exercises into a workout, then ungroup it", async ({ page, signIn }) => {
  await signIn();
  for (const name of ["Lat Pulldown", "Seated Cable Row"]) {
    await page.getByLabel("Find an exercise").fill(name);
    await page.getByRole("link", { name: new RegExp(`^${name}`) }).first().click();
    await page.getByLabel("Weight (lb)", { exact: true }).fill("100");
    await page.getByRole("button", { name: "Log it" }).click();
    await expect(page.getByRole("button", { name: /Edit 100 lb/ })).toBeVisible();
    await page.getByRole("button", { name: "Back" }).click();
  }

  await page.getByRole("button", { name: "View a day" }).click();
  await page.getByRole("button", { name: "+ Group into a workout" }).click();
  const dialog = page.getByRole("dialog", { name: "Group into a workout" });
  await dialog.getByLabel("Name").fill("Pull");
  await dialog.getByRole("button", { name: "Group" }).click();

  await expect(page.getByRole("heading", { name: "Pull" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Workout summary" })).toContainText("2");
  // Same layout as the week summary: muscle-group rows and Acute load as of the workout's day.
  await expect(page.getByRole("list", { name: "Sets by muscle group" }).getByRole("listitem").filter({ hasText: "Back" })).toContainText("6 sets");
  await expect(page.getByRole("region", { name: "Acute load" })).toBeVisible();

  await page.getByRole("button", { name: "Ungroup this workout" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Ungroup" }).click();
  // Back on the day: the entries are still there, no longer grouped.
  await expect(page.getByRole("link", { name: /Lat Pulldown/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Workout Pull/ })).toHaveCount(0);
});
