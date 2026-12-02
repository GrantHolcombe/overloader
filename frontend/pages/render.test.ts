import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { estimatedOneRepMax, liftMetrics, type LogEntry } from "../src/lib/lifting";
import * as rest from "../src/lib/rest";
import * as summary from "../src/lib/summary";
import { quickWeights } from "../src/lib/weights";
import {
  anchorsOf,
  buildFromDisk,
  checkValues,
  fill,
  PagesError,
  renderPages,
  sitemap,
  tokensFrom,
  type Section,
} from "./render";
import { codeValues } from "./values";

const frontend = path.join(import.meta.dirname, "..");
const values = { appName: "PumpMap", siteUrl: "https://pumpmap.app", supportEmail: "support@pumpmap.app" };
const tokens = ":root { --bg: #000; }";
const section: Section = {
  id: "help",
  title: "How PumpMap works",
  description: "Explained.",
  pages: [
    { slug: "a", title: "Page A", description: "About A." },
    { slug: "b", title: "Page B", description: "About B." },
  ],
};
const pagesOf = (a: string, b = '<h1>B</h1><h2 id="x">X</h2>') =>
  renderPages([section], (_, slug) => (slug === "a" ? a : b), values, tokens);

describe("filling values", () => {
  it("fills and escapes {{key}}", () => {
    expect(fill("<p>{{appName}} & {{ x }}</p>", { appName: "Pump<Map>", x: "1" }, "t")).toBe(
      "<p>Pump&lt;Map&gt; & 1</p>",
    );
  });

  it("stops on an unknown key or a TODO value, so placeholders never go live", () => {
    expect(() => fill("{{nope}}", values, "help/a.html")).toThrow(/help\/a.html uses \{\{nope\}\}/);
    expect(() => checkValues({ ...values, operatorName: "TODO" })).toThrow(/operatorName/);
    expect(() => checkValues({ ...values, governingState: " " })).toThrow(/governingState/);
    expect(() => checkValues({ _readme: "TODO later", ...values })).not.toThrow();
  });
});

describe("anchors and links", () => {
  it("needs an id on every h2 and h3, used once", () => {
    expect([...anchorsOf('<h2 id="a">A</h2><h3 id="b">B</h3><p id="c"></p>', "t")]).toEqual(["a", "b", "c"]);
    expect(() => anchorsOf("<h2>No id</h2>", "t")).toThrow(/needs an id/);
    expect(() => anchorsOf('<h2 id="a"></h2><h3 id="a"></h3>', "t")).toThrow(/used twice/);
  });

  it("stops on a link to a missing page or anchor", () => {
    expect(() => pagesOf('<h1>A</h1><a href="/help/b/#x">ok</a> <a href="/">app</a>')).not.toThrow();
    expect(() => pagesOf('<h1>A</h1><a href="/help/c/">gone</a>')).toThrow(/isn't a page/);
    expect(() => pagesOf('<h1>A</h1><a href="/help/b">no slash</a>')).toThrow(/isn't a page/);
    expect(() => pagesOf('<h1>A</h1><a href="/help/b/#y">bad anchor</a>')).toThrow(/has no id "y"/);
  });
});

describe("the pages", () => {
  const pages = pagesOf('<h1>A</h1><p>{{appName}}</p>');

  it("builds an index and one page per entry, at addresses ending in /", () => {
    expect(pages.map((p) => [p.file, p.url])).toEqual([
      ["help/index.html", "/help/"],
      ["help/a/index.html", "/help/a/"],
      ["help/b/index.html", "/help/b/"],
    ]);
    expect(pages[0]!.html).toContain('<a href="/help/a/"><strong>Page A</strong><span>About A.</span></a>');
  });

  it("is a complete, shareable page in the app's colors, with a way back to the app", () => {
    const a = pages[1]!.html;
    expect(a).toMatch(/^<!doctype html>/);
    expect(a).toContain("<title>Page A · PumpMap</title>");
    expect(a).toContain('<meta name="description" content="About A." />');
    expect(a).toContain('<link rel="canonical" href="https://pumpmap.app/help/a/" />');
    expect(a).toContain('<meta property="og:image" content="https://pumpmap.app/og-image.png" />');
    expect(a).toContain(tokens);
    expect(a).toContain('<a class="brand" href="/">');
    expect(a).toContain('<a href="mailto:support@pumpmap.app">');
    expect(a).toContain("<p>PumpMap</p>");
  });

  it("lists them in sitemap.xml with the front page", () => {
    const xml = sitemap(pages, "https://pumpmap.app/");
    expect(xml).toContain("<loc>https://pumpmap.app/</loc>");
    expect(xml).toContain("<loc>https://pumpmap.app/help/b/</loc>");
  });

  it("takes the colors from the app's stylesheet", () => {
    const css = fs.readFileSync(path.join(frontend, "src", "style.css"), "utf8");
    const t = tokensFrom(css);
    expect(t).toContain("--accent: #ff7a1a");
    expect(t).toContain("@media (prefers-color-scheme: light)");
    expect(() => tokensFrom("body {}")).toThrow(PagesError);
  });
});

describe("the knowledge base as written", () => {
  // The real articles, with the same values from the code that the build uses.
  const built = buildFromDisk(frontend, { siteUrl: "https://pumpmap.app", ...codeValues(summary, rest) });

  it("builds with no placeholders or broken links", () => {
    expect(built.length).toBeGreaterThan(5);
    for (const page of built) expect(page.html).not.toMatch(/\{\{|TODO/);
  });

  it("quotes the app's own numbers", () => {
    const acute = built.find((p) => p.url === "/help/acute-load/")!.html;
    expect(acute).toMatch(/a set counts\s+0\.1 less, so a set from six days ago counts 0\.4\./);
    expect(acute).toContain("<td>1</td><td>0.9</td><td>0.8</td>");
    const timer = built.find((p) => p.url === "/help/rest-timer/")!.html;
    expect(timer).toContain("It starts at 2:00");
    expect(timer).toContain("0:45 endurance, 1:30 muscle size, 2:00 default, 3:00 strength, 5:00 heavy strength");
    expect(timer).toMatch(/from\s+15 seconds\s+to\s+15 minutes/);
  });

  it("has the anchors the app links to", () => {
    const acute = built.find((p) => p.url === "/help/acute-load/")!;
    expect(anchorsOf(acute.html, "acute-load").has("freshness")).toBe(true);
  });

  // The worked examples in the articles, checked against the app's own math.
  it("volume-and-1rm: the examples add up", () => {
    const lift = (o: Partial<LogEntry>) => ({ weight: 135, unit: "lb" as const, reps: 8, sets: 3, ...o });
    expect(liftMetrics(lift({}), "lb").volume).toBe(3240);
    const pyramid = lift({ set_details: [{ weight: 135, reps: 10 }, { weight: 155, reps: 6 }, { weight: 145, reps: 8 }] });
    expect(liftMetrics(pyramid, "lb").volume).toBe(3440);
    expect(Math.round(estimatedOneRepMax(100, 10))).toBe(133);
    expect(Math.round(estimatedOneRepMax(185, 8))).toBe(234);
    expect(Math.round(estimatedOneRepMax(195, 5))).toBe(228);
  });

  it("quick-pick-weights: the example buttons are what the app shows", () => {
    const entry = (weight: number, day: string): LogEntry => ({
      id: Number(day.slice(-2)),
      exercise_id: 1,
      weight,
      unit: "lb",
      reps: 5,
      sets: 3,
      set_details: [],
      performed_at: `${day}T12:00:00`,
    });
    const history = [entry(145, "2026-11-20"), entry(135, "2026-11-27")];
    expect(quickWeights({ equipment: "Barbell", muscle_group: "Chest" }, "lb", history, "scaled")).toEqual([125, 130, 135, 150]);
    expect(quickWeights({ equipment: "Barbell", muscle_group: "Chest" }, "lb", [], "scaled")).toEqual([45, 65, 95, 135]);
    expect(quickWeights({ equipment: "Dumbbell", muscle_group: "Arms" }, "lb", [], "scaled")).toEqual([10, 15, 20, 25]);
  });
});
