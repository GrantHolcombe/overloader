<script setup lang="ts">
// "A new version is ready" with a Reload button, instead of the app reloading itself (which
// could happen mid-set and lose what's on the form). Checks for a new version when the app comes
// back to the foreground and every 30 minutes while open, since an installed app can stay open
// for days. The Worker serves sw.js with no-cache, so a deploy is seen on the next check.
import { useRegisterSW } from "virtual:pwa-register/vue";
import { outbox } from "../lib/outbox";

const CHECK_EVERY_MS = 30 * 60 * 1000;

const { needRefresh, updateServiceWorker } = useRegisterSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (!registration) return;
    const check = () => {
      if (navigator.onLine) registration.update().catch(() => {});
    };
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") check();
    });
    setInterval(check, CHECK_EVERY_MS);
  },
});

// Activates the waiting version; the page reloads onto it.
function reload() {
  updateServiceWorker(true);
}
</script>

<template>
  <div v-if="needRefresh" class="update" role="status">
    <span><strong>A new version of Overloader is ready.</strong></span>
    <button type="button" class="btn btn-ghost" :disabled="outbox.syncing" @click="reload">
      {{ outbox.syncing ? "Syncing…" : "Reload" }}
    </button>
  </div>
</template>

<style scoped>
.update {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  padding: 8px 8px 8px 14px;
  border-radius: var(--radius);
  border: 1px solid var(--accent);
  background: var(--surface);
  font-size: 0.9rem;
}
.update span {
  flex: 1;
  min-width: 0;
}
.update .btn {
  color: var(--accent);
}
</style>
