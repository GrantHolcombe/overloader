<script setup lang="ts">
import AppLoader from "./components/AppLoader.vue";
import OutboxBanner from "./components/OutboxBanner.vue";
import UpdateBanner from "./components/UpdateBanner.vue";
import { api, sendQueued } from "./lib/api";
import { flush, startOutbox } from "./lib/outbox";
import { session, setUser } from "./lib/session";

// The service worker is registered by UpdateBanner, which offers new versions instead of
// reloading on its own.

// Refresh the saved account details once per start (e.g. beta access granted since sign-in).
if (session.token) api.me().then(setUser, () => {});

// Send anything logged without signal as soon as there's a chance it gets through.
startOutbox(() => flush(session.user?.id, sendQueued));
</script>

<template>
  <UpdateBanner />
  <OutboxBanner />
  <!-- Keyed by path: going from one exercise straight to another ("Next: …" in a routine)
       builds a fresh screen instead of reusing the last one's state. Query changes (?day, ?week)
       keep the screen; those views watch their query. -->
  <RouterView :key="$route.path" />
  <AppLoader />
</template>
