import { expect, test } from "./fixtures";

// Runs on desktop and phone size: sign in, see the home screen, sign out.
test("sign in with an emailed code, then sign out", async ({ page, signIn }) => {
  await signIn();
  await expect(page.getByRole("heading", { name: "PumpMap" })).toBeVisible();
  await expect(page.getByLabel("Find an exercise")).toBeVisible();
  // Signed in, weights and reps mustn't turn into phone links on iOS.
  await expect(page.locator('meta[name="format-detection"]')).toHaveAttribute(
    "content",
    "telephone=no",
  );

  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("link", { name: "Email support@pumpmap.app" })).toHaveAttribute(
    "href",
    "mailto:support@pumpmap.app",
  );
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/signin");
  // No format-detection tag signed out, so iPhone can offer the emailed code (lib/phone-links.ts).
  await expect(page.locator('meta[name="format-detection"]')).toHaveCount(0);

  // Signed out means signed out: screens send you back to sign in, and / is the landing page.
  await page.goto("/settings");
  await expect(page).toHaveURL("/signin");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Log your lifts. Beat last time." })).toBeVisible();
});

test("a wrong code is refused", async ({ page, allowConsole }) => {
  allowConsole(/status of 401/); // the API refusing the code is the point of this test
  await page.goto("/signin");
  await page.getByLabel("Email").fill(`e2e-wrong-${Date.now()}@example.com`);
  await page.getByRole("button", { name: "Email me a code" }).click();
  await page.getByLabel("Digit 1 of 6").click();
  await page.keyboard.type("000000");
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL("/signin");
});
