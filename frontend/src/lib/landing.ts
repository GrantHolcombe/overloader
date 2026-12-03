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

/** How long each screen of the hero slideshow stays up. */
export const SLIDE_MS = 3000;

/**
 * The hero slideshow ([data-slides]): its screens ([data-slide]) take turns every SLIDE_MS, and
 * the buttons under it ([data-slide-to]) pick one. They take their space from the first paint but
 * stay invisible until this marks them ready, so nothing moves when they appear. It holds still while
 * the pointer or keyboard focus is on it, and never moves by itself with reduced motion; picking
 * a screen restarts the wait. Returns a cleanup.
 */
export function startSlideshow(
  root: HTMLElement | null,
  { reducedMotion = false, interval = SLIDE_MS }: { reducedMotion?: boolean; interval?: number } = {},
): () => void {
  const show = root?.querySelector<HTMLElement>("[data-slides]");
  if (!show) return () => {};
  const slides = [...show.querySelectorAll<HTMLElement>("[data-slide]")];
  const buttons = [...show.querySelectorAll<HTMLButtonElement>("[data-slide-to]")];
  const picker = show.querySelector<HTMLElement>("[role=group]");
  if (slides.length < 2) return () => {};
  picker?.classList.add("is-ready");

  let current = Math.max(0, slides.findIndex((s) => s.classList.contains("is-active")));
  const go = (index: number) => {
    current = (index + slides.length) % slides.length;
    slides.forEach((s, i) => {
      s.classList.toggle("is-active", i === current);
      s.setAttribute("aria-hidden", String(i !== current));
    });
    buttons.forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.slideTo) === current)));
  };
  go(current);

  let timer: ReturnType<typeof setInterval> | undefined;
  let held = false;
  const stop = () => clearInterval(timer);
  const start = () => {
    stop();
    if (!reducedMotion && !held) timer = setInterval(() => go(current + 1), interval);
  };
  const hold = () => {
    held = true;
    stop();
  };
  const release = (event: Event) => {
    // Focus moving between the slideshow's own buttons isn't leaving it.
    if (event instanceof FocusEvent && show.contains(event.relatedTarget as Node | null)) return;
    held = false;
    start();
  };
  const pick = (event: MouseEvent) => {
    const button = (event.target as Element | null)?.closest<HTMLButtonElement>("[data-slide-to]");
    if (!button) return;
    go(Number(button.dataset.slideTo));
    start();
  };
  show.addEventListener("click", pick);
  show.addEventListener("pointerenter", hold);
  show.addEventListener("pointerleave", release);
  show.addEventListener("focusin", hold);
  show.addEventListener("focusout", release);
  start();
  return () => {
    stop();
    show.removeEventListener("click", pick);
    show.removeEventListener("pointerenter", hold);
    show.removeEventListener("pointerleave", release);
    show.removeEventListener("focusin", hold);
    show.removeEventListener("focusout", release);
  };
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
