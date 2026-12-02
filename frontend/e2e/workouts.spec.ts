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
  // A fresh screen for the new exercise (it used to keep Back Squat's state).
  await expect(page.getByRole("heading", { name: "Bench Press" })).toBeVisible();
  await expect(page.getByText("No logs yet.")).toBeVisible();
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
  // Same layout as the week summary: muscle-group rows, and Acute load for this workout.
  await expect(page.getByRole("list", { name: "Sets by muscle group" }).getByRole("listitem").filter({ hasText: "Back" })).toContainText("6 sets");
  await expect(page.getByRole("region", { name: "Acute load" })).toBeVisible();

  await page.getByRole("button", { name: "Ungroup this workout" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Ungroup" }).click();
  // Back on the day: the entries are still there, no longer grouped.
  // Scoped to the day: the full exercise list further down also has a "Lat Pulldown" link.
  await expect(page.getByRole("list", { name: "Not in a workout" }).getByRole("link", { name: /Lat Pulldown/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "Workout: Pull" })).toHaveCount(0);
});

test("two workouts in a day get their own boxes; rows open exercises, the heading opens its summary", async ({ page, signIn }) => {
  await signIn();
  const logOne = async (name: string) => {
    await page.getByLabel("Find an exercise").fill(name);
    await page.getByRole("link", { name: new RegExp(`^${name}`) }).first().click();
    await page.getByLabel("Weight (lb)", { exact: true }).fill("100");
    await page.getByRole("button", { name: "Log it" }).click();
    await expect(page.getByRole("button", { name: /Edit 100 lb/ })).toBeVisible();
    await page.getByRole("button", { name: "Back" }).click();
  };
  for (const name of ["Bench Press", "Back Squat", "Leg Press"]) await logOne(name);

  // Lifting at lunch, legs after work: two groups the same day.
  const group = async (name: string, keep: string[]) => {
    await page.getByRole("button", { name: "+ Group into a workout" }).click();
    const dialog = page.getByRole("dialog", { name: "Group into a workout" });
    await dialog.getByLabel("Name").fill(name);
    for (const box of await dialog.getByRole("checkbox").all()) await box.uncheck();
    for (const exercise of keep) await dialog.getByRole("checkbox", { name: new RegExp(`^${exercise}`) }).check();
    await dialog.getByRole("button", { name: "Group" }).click();
    await expect(page.getByRole("heading", { name })).toBeVisible();
    await page.goBack();
  };
  await page.getByRole("button", { name: "View a day" }).click();
  await group("Push", ["Bench Press"]);
  await group("Legs", ["Back Squat", "Leg Press"]);

  // Each workout is its own box, holding only its own exercises.
  const push = page.getByRole("region", { name: "Workout: Push" });
  const legs = page.getByRole("region", { name: "Workout: Legs" });
  await expect(push.getByRole("listitem")).toHaveText([/Bench Press/]);
  await expect(legs.getByRole("listitem")).toHaveText([/Back Squat/, /Leg Press/]);

  // A grouped row does what any row does: opens the exercise.
  await legs.getByRole("link", { name: /Leg Press/ }).click();
  await expect(page.getByRole("heading", { name: "Leg Press" })).toBeVisible();
  await page.goBack();

  // The box's heading opens that workout's summary.
  await legs.getByRole("link", { name: /Workout\s*Legs/ }).click();
  await expect(page.getByRole("heading", { name: "Legs" })).toBeVisible();
  // Acute load covers only this workout: legs, not the bench press from "Push" earlier today.
  const load = page.getByRole("region", { name: "Acute load" });
  await expect(load.getByRole("listitem").first()).toContainText(/Legs\s*6 sets/);
  await expect(load.getByRole("listitem").filter({ hasText: "Chest" })).toContainText("Not trained");
  await expect(load).not.toContainText("weighted toward"); // one session: no freshness weighting
  await expect(page.getByRole("region", { name: "Workout summary" })).toContainText("Exercises");
});
