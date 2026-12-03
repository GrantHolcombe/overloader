// The landing page: static HTML in index.html (#landing, from pages/landing.html), shown to
// signed-out visitors at / instead of the app. index.html decides before the first paint (an
// inline script sets html.in-app); App.vue keeps that right afterwards with syncLanding().

/** The landing page is for a signed-out visitor at /; everyone and everywhere else gets the app. */
export const showsLanding = (path: string, signedIn: boolean) => path === "/" && !signedIn;

export function syncLanding(show: boolean) {
  const was = !document.documentElement.classList.contains("in-app");
  document.documentElement.classList.toggle("in-app", !show);
  if (show && !was) window.scrollTo(0, 0); // arriving from the app: start at the top
}

/**
 * Makes the landing page's links to app screens (data-app-link, e.g. "Get started" → /signin)
 * move within the app instead of reloading it, and wires its install button
 * (data-install: the browser's prompt, or Safari's steps on iPhone). Returns a cleanup.
 */
export function enhanceLanding(
  root: HTMLElement | null,
  go: (path: string) => void,
  install: () => void,
): () => void {
  if (!root) return () => {};
  const onClick = (event: MouseEvent) => {
    const target = event.target as Element | null;
    if (target?.closest("[data-install]")) {
      install();
      return;
    }
    const link = target?.closest<HTMLAnchorElement>("a[data-app-link]");
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    go(link.getAttribute("href")!);
  };
  root.addEventListener("click", onClick);
  return () => root.removeEventListener("click", onClick);
}
