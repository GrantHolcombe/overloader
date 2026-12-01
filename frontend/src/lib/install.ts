// Installing the app (ported from Setups.Bike's src/pwa.ts). Chrome, Edge and Android offer an
// install prompt; iPhone and iPad Safari don't, so people use Share > Add to Home Screen.
import { reactive } from "vue";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
export const install = reactive({ canPrompt: false, installed: false });

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // keep it for our own button instead of the browser's mini-bar
    deferred = e as BeforeInstallPromptEvent;
    install.canPrompt = true;
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    install.canPrompt = false;
    install.installed = true;
  });
}

export type InstallOption = "prompt" | "ios" | null;

/** What to offer: the browser's prompt, iPhone instructions, or nothing (already installed, or
 * a browser that can't install). Pure, for tests. */
export function chooseInstallOption(env: { standalone: boolean; canPrompt: boolean; ios: boolean }): InstallOption {
  if (env.standalone) return null;
  if (env.canPrompt) return "prompt";
  if (env.ios) return "ios";
  return null;
}

export const isStandalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** iPadOS reports itself as a Mac, so a Mac with touch counts as iOS. */
export const isIOS = (ua = navigator.userAgent, touchPoints = navigator.maxTouchPoints) =>
  /iphone|ipad|ipod/i.test(ua) || (ua.includes("Macintosh") && touchPoints > 1);

/** Safari is the only iOS browser that reliably offers Add to Home Screen. */
export const isIOSSafari = (ua = navigator.userAgent) => !/crios|fxios|edgios|opios|gsa\//i.test(ua);

export function installOption(): InstallOption {
  return chooseInstallOption({
    standalone: install.installed || isStandalone(),
    canPrompt: install.canPrompt,
    ios: isIOS(),
  });
}

/** Shows the browser's install dialog. True if the user installed. */
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const e = deferred;
  deferred = null;
  install.canPrompt = false;
  await e.prompt();
  return (await e.userChoice).outcome === "accepted";
}
