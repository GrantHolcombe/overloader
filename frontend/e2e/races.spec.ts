import type { Page, Route } from "@playwright/test";
import { expect, test } from "./fixtures";

// Regression tests for a race found under load (2026-12-01): logging right after opening an
// exercise, while its history is still loading. The two requests can finish in either order,
// and the history can be built before or after the new entry is saved. The screen must show the
// new entry exactly once either way. These hold the requests to force each ordering.

/** Opens Bench Press with its history request held until `release()`. */
async function openWithHeldHistory(page: Page) {
  let held: Route | undefined;
  let gotIt!: () => void;
  const arrived = new Promise<void>((r) => (gotIt = r));
  await page.route(/\/api\/exercises\/\d+\/logs$/, async (route) => {
    if (route.request().method() !== "GET" || held) return route.fallback();
    held = route;
    gotIt();
  });
  await page.getByLabel("Find an exercise").fill("Bench Press");
  await page.getByRole("link", { name: /^Bench Press/ }).first().click();
  await arrived;
  return { history: () => held! };
}

/** Holds the next "Log it" POST: returns once the server has saved it, before the reply lands. */
async function holdTheLog(page: Page) {
  let saved!: (r: { route: Route; response: Awaited<ReturnType<Route["fetch"]>> }) => void;
  const done = new Promise<{ route: Route; response: Awaited<ReturnType<Route["fetch"]>> }>((r) => (saved = r));
  await page.route(/\/api\/exercises\/\d+\/logs$/, async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    const response = await route.fetch(); // the server has saved it
    saved({ route, response });
  });
  return done;
}

test("history built after the save, arriving before the reply: shown once", async ({ page, signIn }) => {
  await signIn();
  const { history } = await openWithHeldHistory(page);
  const logged = holdTheLog(page);
  await page.getByLabel("Weight (lb)", { exact: true }).fill("100");
  await page.getByRole("button", { name: "Log it" }).click();
  const post = await logged;

  // History runs now (it includes the new entry) and arrives first; then the reply.
  await history().continue();
  await expect(page.getByText("No logs yet.")).toBeHidden();
  await post.route.fulfill({ response: post.response });

  await expect(page.getByRole("status")).toHaveText("Logged");
  await expect(page.getByRole("button", { name: /Edit 100 lb/ })).toHaveCount(1);
});

test("history built before the save, arriving after the reply: still shown", async ({ page, signIn }) => {
  await signIn();
  const { history } = await openWithHeldHistory(page);
  // Build the (empty) history now, but hold its answer until after the log's reply.
  const stale = await history().fetch();

  await page.getByLabel("Weight (lb)", { exact: true }).fill("100");
  await page.getByRole("button", { name: "Log it" }).click();
  await expect(page.getByRole("status")).toHaveText("Logged");

  await history().fulfill({ response: stale });
  await expect(page.getByRole("button", { name: /Edit 100 lb/ })).toHaveCount(1);
});
