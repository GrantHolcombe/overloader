import { createApp } from "vue";
import App from "./App.vue";
import { router } from "./router";
import "./style.css";

// iOS Safari ignores user-scalable=no in a browser tab, so stop pinch zoom here too (installed to
// the home screen, the viewport meta already does it).
document.addEventListener("gesturestart", (event) => event.preventDefault());

// Tapping outside a text or number field closes the phone keyboard. iPhone number pads have no
// Enter key, so this (and iOS's own Done in the bar above the keyboard) is the way out.
document.addEventListener(
  "touchstart",
  (event) => {
    const active = document.activeElement;
    if (!(active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement)) return;
    const target = event.target as Element | null;
    if (target?.closest("input, textarea, select, label")) return;
    active.blur();
  },
  { passive: true },
);

createApp(App).use(router).mount("#app");
