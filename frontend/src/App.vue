<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import AppLoader from "./components/AppLoader.vue";
import OutboxBanner from "./components/OutboxBanner.vue";
import RestTimer from "./components/RestTimer.vue";
import UpdateBanner from "./components/UpdateBanner.vue";
import UpgradeDialog from "./components/UpgradeDialog.vue";
import { api, sendQueued } from "./lib/api";
import { flush, startOutbox } from "./lib/outbox";
import { resumeRest } from "./lib/rest";
import { session, setUser } from "./lib/session";

// The service worker is registered by UpdateBanner, which offers new versions instead of
// reloading on its own.

// Refresh the saved account details once per start (e.g. beta access granted since sign-in).
if (session.token) api.me().then(setUser, () => {});

// Send anything logged without signal as soon as there's a chance it gets through.
startOutbox(() => flush(session.user?.id, sendQueued));

// A rest timer that was running before a reload carries on.
resumeRest();
const route = useRoute();
const showRestPill = computed(() => !!session.token && !/^\/exercise\/[^/]+$/.test(route.path));
</script>

<template>
  <UpdateBanner />
  <OutboxBanner />
  <!-- The rest timer follows you between screens. The logging form shows its own. -->
  <RestTimer v-if="showRestPill" pill />
  <!-- Keyed by path: going from one exercise straight to another ("Next: …" in a routine)
       builds a fresh screen instead of reusing the last one's state. Query changes (?day, ?week)
       keep the screen; those views watch their query. -->
  <RouterView :key="$route.path" />
  <AppLoader />
  <UpgradeDialog />
</template>
