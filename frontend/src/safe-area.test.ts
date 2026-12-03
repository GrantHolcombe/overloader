// On an iPhone home-screen app the page runs under the status bar and home indicator, and iOS
// blurs a band just past them. Spacing that only reaches the safe-area inset (max(16px, inset))
// left the header and the bottom of the page in that blur, so every use adds room beyond it.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.join(import.meta.dirname, "..");
const files = [
  "src/style.css",
  "pages/render.ts",
  ...fs.readdirSync(path.join(root, "src/components")).filter((f) => f.endsWith(".vue")).map((f) => `src/components/${f}`),
  ...fs.readdirSync(path.join(root, "src/views")).filter((f) => f.endsWith(".vue")).map((f) => `src/views/${f}`),
];

describe("safe-area spacing", () => {
  it.each(files)("%s never stops right at the inset", (file) => {
    const source = fs.readFileSync(path.join(root, file), "utf8");
    for (const line of source.split("\n").filter((l) => l.includes("env(safe-area-inset"))) {
      expect(line, `${file}: ${line.trim()}`).toMatch(/calc\(env\(safe-area-inset-\w+\) \+ \d+px\)/);
    }
  });

  it("the page edges come from the shared tokens", () => {
    const css = fs.readFileSync(path.join(root, "src/style.css"), "utf8");
    expect(css).toMatch(/#app \{[^}]*padding: var\(--edge-top\) 16px var\(--edge-bottom\);/);
    expect(fs.readFileSync(path.join(root, "pages/render.ts"), "utf8")).toContain("padding: var(--edge-top) 16px var(--edge-bottom)");
  });
});
