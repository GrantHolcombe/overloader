// Screenshots for the landing page (pages/landing.html), in light and dark: a new account gets a
// couple of weeks of made-up training through the API, then the logging screen and the week
// summary are captured at phone size and written to public/landing/ as WebP.
// Run from frontend/:  npm run landing:shots  (see playwright.shots.config.ts)
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";
import { signInAsNewUser } from "../e2e/fixtures";

const OUT = resolve(import.meta.dirname, "../public/landing");
// A phone's width; the height leaves out what's below the fold.
const VIEWPORT = { width: 390, height: 760 };
// Shown at up to 300 CSS px wide on the landing page: 2x for sharp phone screens.
const WIDTH = 600;

type Logged = { name: string; daysAgo: number; weight: number; reps: number; sets: number };

// The week before (for "last time" and the comparison) and this week, across most muscle groups.
const TRAINING: Logged[] = [
  { name: "Bench Press", daysAgo: 7, weight: 135, reps: 8, sets: 3 },
  { name: "Overhead Press", daysAgo: 7, weight: 85, reps: 8, sets: 3 },
  { name: "Back Squat", daysAgo: 5, weight: 185, reps: 5, sets: 3 },
  { name: "Barbell Row", daysAgo: 5, weight: 115, reps: 8, sets: 3 },
  { name: "Back Squat", daysAgo: 3, weight: 195, reps: 5, sets: 3 },
  { name: "Romanian Deadlift", daysAgo: 3, weight: 155, reps: 8, sets: 3 },
  { name: "Barbell Row", daysAgo: 2, weight: 120, reps: 8, sets: 3 },
  { name: "Barbell Curl", daysAgo: 2, weight: 60, reps: 10, sets: 3 },
  { name: "Overhead Press", daysAgo: 1, weight: 90, reps: 8, sets: 3 },
  { name: "Incline Bench Press", daysAgo: 1, weight: 115, reps: 8, sets: 3 },
];

async function seed(page: Page) {
  await page.evaluate(async (training: Logged[]) => {
    const { token } = JSON.parse(localStorage.getItem("pumpmap.session")!);
    const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
    const exercises: { id: number; name: string }[] = await (await fetch("/api/exercises", { headers })).json();
    for (const t of training) {
      const ex = exercises.find((e) => e.name === t.name);
      if (!ex) throw new Error(`No exercise named ${t.name}`);
      const when = new Date();
      when.setDate(when.getDate() - t.daysAgo);
      when.setHours(18, 0, 0, 0);
      const res = await fetch(`/api/exercises/${ex.id}/logs`, {
        method: "POST",
        headers,
        body: JSON.stringify({ weight: t.weight, reps: t.reps, sets: t.sets, performed_at: when.toISOString() }),
      });
      if (!res.ok) throw new Error(`Logging ${t.name}: ${res.status} ${await res.text()}`);
    }
  }, TRAINING);
}

async function save(page: Page, name: string) {
  const png = await page.screenshot({ animations: "disabled", caret: "hide" });
  await sharp(png).resize({ width: WIDTH }).webp({ quality: 82 }).toFile(resolve(OUT, `${name}.webp`));
}

for (const scheme of ["light", "dark"] as const) {
  test(`landing screenshots, ${scheme}`, async ({ browser }) => {
    mkdirSync(OUT, { recursive: true });
    const context = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: 2,
      colorScheme: scheme,
      reducedMotion: "reduce",
      extraHTTPHeaders: { "x-e2e-client-ip": `10.9.${scheme === "light" ? 1 : 2}.${Math.floor(Math.random() * 250) + 1}` },
    });
    const page = await context.newPage();
    await signInAsNewUser(page);
    await seed(page);

    // Logging bench press: last week's 135 × 8 × 3 filled in, a tap on 140 makes it a new PR.
    await page.goto("/");
    await page.getByLabel("Find an exercise").fill("Bench Press");
    await page.getByRole("link", { name: /^Bench Press/ }).first().click();
    await expect(page.getByText("Matches last time")).toBeVisible();
    await page.getByRole("button", { name: "Set weight to 140 lb" }).click();
    await expect(page.getByText("New PR if you log this")).toBeVisible();
    await save(page, `log-${scheme}`);

    // The week summary: stat cards and the body map.
    await page.goto("/summary");
    await expect(page.getByRole("heading", { name: /Acute load/i })).toBeVisible();
    await save(page, `week-${scheme}`);
    await context.close();
  });
}
