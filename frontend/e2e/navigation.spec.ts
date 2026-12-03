import { expect, test } from "./fixtures";

// The progress chart and the log both have a Back button. The chart's used to open the log as a
// new page, so the log's Back returned to the chart and the two looped with no way home.
test("Back from the progress chart and then the log goes home", async ({ page, signIn }) => {
  await signIn();
  const home = page.getByLabel("Find an exercise");
  const openTreadmill = async () => {
    await home.fill("Treadmill");
    await page.getByRole("link", { name: /^Treadmill/ }).first().click();
    await expect(page.getByLabel("Minutes", { exact: true })).toBeVisible();
    return new URL(page.url()).pathname;
  };
  await openTreadmill();
  await page.getByLabel("Minutes", { exact: true }).fill("20");
  await page.getByRole("button", { name: "Log it" }).click();
  await expect(page.getByRole("status")).toHaveText("Logged");

  // Back and forth a couple of times, then home.
  for (let i = 0; i < 2; i++) {
    await page.getByRole("link", { name: "View progress chart" }).click();
    await expect(page.getByText("Minutes logged that day.")).toBeVisible();
    await page.getByRole("button", { name: "Back to logging" }).click();
    await expect(page.getByLabel("Minutes", { exact: true })).toBeVisible();
  }
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(home).toBeVisible();

  // The chart opened directly (a shared link, a reload): Back goes to the log, then home.
  const log = await openTreadmill();
  await page.goto(`${log}/progress`);
  await page.getByRole("button", { name: "Back to logging" }).click();
  await expect(page).toHaveURL(new RegExp(`${log}$`));
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(home).toBeVisible();
});
