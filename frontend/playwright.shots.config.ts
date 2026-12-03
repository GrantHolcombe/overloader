// The landing page's screenshots (public/landing/), taken from the real app with made-up data by
// shots/landing.shots.ts. Same servers as the e2e tests. `npm run landing:shots`, then look at
// the images before committing them.
import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

export default defineConfig({
  ...base,
  testDir: "./shots",
  testMatch: /\.shots\.ts$/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  projects: [{ name: "shots", use: { channel: process.env.CI ? undefined : "chrome" } }],
});
