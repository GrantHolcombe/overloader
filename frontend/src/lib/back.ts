// The in-app Back button. It means "up a level", never sideways or down: each screen lists the
// screens above it (meta.back in routes.ts), and Back returns to the page you came from only if
// it's one of them, otherwise it goes to the screen's default parent. Since parents form a tree
// with Home at the top (routes.test.ts checks), Back always ends at Home and can't loop. Forward
// links can go anywhere.
//
// This replaced each screen's own "go back in history" rule, which looped: the progress chart's
// Back opened the exercise as a new page, so the exercise's Back returned to the chart.
import { useRoute, useRouter, type RouteLocationNormalized } from "vue-router";

/** The parts of a route Back looks at (a current route, or one resolved from history). */
export type Place = Pick<RouteLocationNormalized, "matched" | "params" | "query" | "meta">;

export interface BackRule {
  /** Route paths, as written in routes.ts, that Back may return to. */
  parents: string[];
  /** Where Back goes when you didn't come from a parent (a link, a reload). Must resolve to one
   *  of `parents`. Default: the first parent, with this screen's params filled in. */
  fallback?: (route: Place) => string;
}

declare module "vue-router" {
  interface RouteMeta {
    /** Sign-in and other pages that don't need an account. */
    public?: boolean;
    /** The screen's name in docs/NAVIGATION.md. */
    screen?: string;
    back?: BackRule;
  }
}

/** The route's path as written in routes.ts ("/exercise/:id"). */
export const routePath = (loc: Place) => loc.matched.at(-1)?.path;

/** "/exercise/:id" with the params filled in. */
export const fillPath = (path: string, params: RouteLocationNormalized["params"]) =>
  path.replace(/:(\w+)/g, (_, name: string) => String(params[name]));

/** A parent nested in this screen's path (an exercise above its chart) must be the same one. */
function isParent(rule: BackRule, current: Place, previous: Place) {
  const path = routePath(previous);
  const here = routePath(current) ?? "";
  if (!path || !rule.parents.includes(path)) return false;
  if (!here.startsWith(`${path}/`)) return true;
  return Object.entries(previous.params).every(([k, v]) => current.params[k] === v);
}

/** "history" to step back to the page you came from, or the path to go to instead. */
export function backTarget(current: Place, previous?: Place): "history" | string {
  const rule = current.meta.back;
  if (!rule) return "/";
  if (previous && isParent(rule, current, previous)) return "history";
  return rule.fallback ? rule.fallback(current) : fillPath(rule.parents[0] ?? "/", current.params);
}

export function useBack() {
  const router = useRouter();
  const route = useRoute();
  return () => {
    const back = router.options.history.state.back;
    const target = backTarget(route, typeof back === "string" ? router.resolve(back) : undefined);
    // Stepping back keeps history tidy; otherwise swap this page for its parent rather than
    // stacking a new one on top.
    if (target === "history") router.back();
    else router.replace(target);
  };
}
