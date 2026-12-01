<script setup lang="ts">
import OutboxBanner from "./components/OutboxBanner.vue";
import UpdateBanner from "./components/UpdateBanner.vue";
import { sendQueued } from "./lib/api";
import { flush, startOutbox } from "./lib/outbox";
import { session } from "./lib/session";

// The service worker is registered by UpdateBanner, which offers new versions instead of
// reloading on its own.

// Send anything logged without signal as soon as there's a chance it gets through.
startOutbox(() => flush(session.user?.id, sendQueued));
</script>

<template>
  <UpdateBanner />
  <OutboxBanner />
  <RouterView />
</template>
