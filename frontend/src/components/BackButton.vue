<script setup lang="ts">
// Every screen's Back. Where it goes is set per screen in routes.ts (see lib/back.ts).
import { useBack } from "../lib/back";

defineProps<{ label?: string }>();
const goBack = useBack();
</script>

<template>
  <button type="button" class="btn btn-ghost icon-btn" :aria-label="label ?? 'Back'" @click="goBack">‹</button>
</template>
