<script setup lang="ts">
// iPhone and iPad have no install button, so this explains Safari's Share > Add to Home Screen
// (ported from Setups.Bike's InstallHelpDialog).
import AppModal from "./AppModal.vue";
import { isIOSSafari } from "../lib/install";

defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();
const inSafari = isIOSSafari();
</script>

<template>
  <AppModal :open="open" title="Add Overloader to your Home Screen" @close="emit('close')">
    <p class="muted intro">It opens full screen like an app, works offline, and you stay signed in.</p>
    <p v-if="!inSafari" class="note">
      Open this page in <strong>Safari</strong> first. Other iPhone browsers may not offer Add to
      Home Screen.
    </p>
    <ol class="steps">
      <li>
        Tap
        <svg class="icon" viewBox="0 0 24 24" aria-label="Share" role="img">
          <path d="M12 3v12M8 7l4-4 4 4" />
          <path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
        </svg>
        <strong>Share</strong> in Safari's toolbar
      </li>
      <li>
        Scroll down and tap
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="4" y="4" width="16" height="16" rx="3" />
          <path d="M12 8v8M8 12h8" />
        </svg>
        <strong>Add to Home Screen</strong>
      </li>
      <li>Tap <strong>Add</strong></li>
    </ol>
    <template #actions>
      <button type="button" class="btn btn-primary full" autofocus @click="emit('close')">Got it</button>
    </template>
  </AppModal>
</template>

<style scoped>
.full {
  grid-column: 1 / -1;
}
.intro {
  margin: 0 0 10px;
}
.note {
  margin: 0 0 10px;
  font-size: 0.9rem;
}
.steps {
  margin: 0;
  padding-left: 1.4em;
}
.steps li {
  padding: 6px 0;
}
.steps li::marker {
  font-weight: 700;
}
.icon {
  width: 1.15em;
  height: 1.15em;
  vertical-align: text-bottom;
  margin: 0 2px;
  fill: none;
  stroke: var(--accent);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
