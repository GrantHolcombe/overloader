import { expect, test } from "./fixtures";

test("the Privacy Policy is public and linked from sign-in; Terms are marked as a draft", async ({ page }) => {
  await page.goto("/signin");
  await page.getByRole("link", { name: "Privacy Policy" }).click();
  await expect(page).toHaveURL(/\/legal\/privacy\/$/);
  await expect(page.getByRole("heading", { level: 1, name: "Privacy Policy" })).toBeVisible();
  await expect(page.getByText("Draft. This isn't in effect yet")).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);

  // A draft says so and stays out of search.
  await page.goto("/legal/terms/");
  await expect(page.getByText("Draft. This isn't in effect yet")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});
