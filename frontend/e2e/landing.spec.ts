import { expect, test } from "./fixtures";

// The landing page (pages/landing.html, in index.html): signed-out visitors at / get the pitch,
// everyone else gets the app, and neither ever shows the other.
const pitch = { name: "Log your lifts. Beat last time." };

test("a signed-out visitor at / gets the pitch, and Get started opens sign-in in the app", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", pitch)).toBeVisible();
  await expect(page.getByRole("img", { name: /Logging bench press/ })).toBeVisible();
  await expect(page.getByLabel("Email")).toBeHidden();

  // Within the app, not a reload: a value set on the page survives the move.
  await page.evaluate(() => ((window as unknown as { stayed: boolean }).stayed = true));
  await page.getByRole("link", { name: "Get started" }).first().click();
  await expect(page).toHaveURL("/signin");
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByRole("heading", pitch)).toBeHidden();
  expect(await page.evaluate(() => (window as unknown as { stayed?: boolean }).stayed)).toBe(true);

  // And back again from sign-in.
  await page.getByRole("link", { name: "What's PumpMap?" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", pitch)).toBeVisible();
});

test("the pitch is in the HTML itself, for search engines and link previews", async ({ request }) => {
  const html = await (await request.get("/")).text();
  expect(html).toContain("Log your lifts. Beat last time.");
  expect(html).toContain('href="/legal/privacy/#health-information"');
  expect(html).toContain('property="og:title"');
});

test("the hero's slideshow takes turns, and its buttons pick a screen", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  const log = page.getByRole("img", { name: /Logging bench press/ });
  const week = page.getByRole("img", { name: /The week summary/ });
  await expect(log).toBeVisible();
  await expect(week).toBeHidden();
  await expect(page.getByRole("button", { name: "Last time" })).toHaveAttribute("aria-pressed", "true");

  // On its own, after a few seconds.
  await page.clock.runFor(3500);
  await expect(week).toBeVisible();
  await expect(log).toBeHidden();
  await expect(page.getByRole("button", { name: "Your week" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("link", { name: "How the shading works" })).toBeVisible();

  // Or by choice.
  await page.getByRole("button", { name: "Last time" }).click();
  await expect(log).toBeVisible();
  await expect(week).toBeHidden();
});

test("the slideshow's buttons don't move the page when they appear", async ({ page }) => {
  // Wide enough for the side-by-side hero, where a taller right column would push the pitch down.
  await page.setViewportSize({ width: 1280, height: 800 });
  const measure = async () => ({
    pitch: (await page.getByRole("heading", pitch).boundingBox())!.y,
    getStarted: (await page.getByRole("link", { name: "Get started" }).nth(1).boundingBox())!.y,
    features: (await page.getByRole("heading", { name: "Built for the gym floor" }).boundingBox())!.y,
  });

  await page.goto("/");
  const picker = page.getByRole("group", { name: "Show a screen" });
  await expect(page.getByRole("button", { name: "Your week" })).toBeVisible();
  const ready = await measure();

  // Before the script marks them ready (as at first paint), the buttons hold their space but
  // can't be seen or used. (Blocking the script here would also drop the dev server's CSS.)
  await picker.evaluate((el) => el.classList.remove("is-ready"));
  await expect(page.getByRole("button", { name: "Your week" })).toBeHidden();
  expect(await measure()).toEqual(ready);
});

test("with reduced motion, the slideshow only moves when asked", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install();
  await page.goto("/");
  await page.clock.runFor(20_000);
  await expect(page.getByRole("img", { name: /Logging bench press/ })).toBeVisible();
  await page.getByRole("button", { name: "Your week" }).click();
  await expect(page.getByRole("img", { name: /The week summary/ })).toBeVisible();
});

test("its links reach the knowledge base and the legal pages", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "How records work" }).click();
  await expect(page).toHaveURL("/help/records/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.goto("/");
  await page.getByRole("link", { name: "Privacy Policy" }).click();
  await expect(page).toHaveURL("/legal/privacy/#health-information");
});

test("a signed-in visitor never sees it, and signing out doesn't bring it back", async ({ page, signIn }) => {
  await signIn();
  await expect(page.getByLabel("Find an exercise")).toBeVisible();
  await expect(page.getByRole("heading", pitch)).toBeHidden();

  // Before any script runs, index.html's own check already hides it.
  await page.goto("/");
  expect(await page.evaluate(() => document.documentElement.classList.contains("in-app"))).toBe(true);
  await expect(page.getByLabel("Find an exercise")).toBeVisible();
  await expect(page.getByRole("heading", pitch)).toBeHidden();

  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/signin");
  await expect(page.getByRole("heading", pitch)).toBeHidden();
});

test("other addresses get the app, not the pitch", async ({ page }) => {
  await page.goto("/signin");
  expect(await page.evaluate(() => document.documentElement.classList.contains("in-app"))).toBe(true);
  await expect(page.getByRole("heading", pitch)).toBeHidden();
  // A screen that needs signing in still goes to sign-in.
  await page.goto("/summary");
  await expect(page).toHaveURL("/signin");
});
