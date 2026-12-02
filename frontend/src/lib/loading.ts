// The full-screen loader (components/AppLoader.vue) shows while any tracked load is running and
// has taken longer than SHOW_AFTER_MS, so fast loads never flash it. Track page loads (opening a
// screen and fetching its data), not background work like the offline sync or a quick log.
import { computed, reactive } from "vue";

export const SHOW_AFTER_MS = 300;

const state = reactive({ running: 0, slow: false });
let timer: ReturnType<typeof setTimeout> | undefined;

function settle() {
  state.running--;
  if (state.running === 0) {
    clearTimeout(timer);
    state.slow = false;
  }
}

/** Runs `work` as a tracked load: `await track(api.logs(id))`. Returns its result. */
export async function track<T>(work: Promise<T>): Promise<T> {
  state.running++;
  if (state.running === 1) timer = setTimeout(() => (state.slow = true), SHOW_AFTER_MS);
  try {
    return await work;
  } finally {
    settle();
  }
}

/** True while the loader should be on screen. */
export const loaderVisible = computed(() => state.running > 0 && state.slow);
