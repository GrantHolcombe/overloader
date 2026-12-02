// Numbers the articles quote ({{freshnessStep}}, {{restDefault}}, ...), taken from the app's own
// code so an article can't drift from what the app does. The plugin (plugin.ts) loads the modules
// through Vite; the tests pass them in directly.
import type * as Rest from "../src/lib/rest.ts";
import type * as Summary from "../src/lib/summary.ts";
import type { Values } from "./render.ts";

type SummaryValues = Pick<typeof Summary, "freshness" | "FRESHNESS_STEP">;
type RestValues = Pick<
  typeof Rest,
  "DEFAULT_REST" | "EXTRA_REST" | "MAX_REST" | "MIN_REST" | "REST_PRESETS" | "formatClock"
>;

export function codeValues(summary: SummaryValues, rest: RestValues): Values {
  const round = (n: number) => String(Math.round(n * 100) / 100);
  return {
    freshnessStep: round(summary.FRESHNESS_STEP),
    // freshness0 ... freshness6: what a set counts for, 0 to 6 days before.
    ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [`freshness${d}`, round(summary.freshness(d))])),
    restDefault: rest.formatClock(rest.DEFAULT_REST),
    restMin: `${rest.MIN_REST} seconds`,
    restMax: `${rest.MAX_REST / 60} minutes`,
    restExtra: String(rest.EXTRA_REST),
    restPresets: rest.REST_PRESETS.map((p) => `${rest.formatClock(p.seconds)} ${p.hint.toLowerCase()}`).join(", "),
  };
}
