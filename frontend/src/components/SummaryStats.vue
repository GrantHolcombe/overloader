<script setup lang="ts">
// The 2x2 stat cards at the top of a summary (week or workout): label, big number, and, when
// there's something to compare with, a "+3 vs last week" line (green when up).
defineProps<{
  label: string;
  stats: { label: string; value: string; diff?: string }[];
  /** e.g. "vs last week"; leave out for no comparison line. */
  vsLabel?: string;
}>();
</script>

<template>
  <section class="stats" :aria-label="label">
    <div v-for="s in stats" :key="s.label" class="card stat">
      <span class="muted">{{ s.label }}</span>
      <strong>{{ s.value }}</strong>
      <small v-if="vsLabel" :class="{ up: s.diff?.startsWith('+') }">
        {{ s.diff ? `${s.diff} ${vsLabel}` : `Same as ${vsLabel.slice(3)}` }}
      </small>
    </div>
  </section>
</template>

<style scoped>
.stats {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 16px;
}
.stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 12px 14px;
  min-width: 0;
}
.stat span {
  font-size: 0.85rem;
}
.stat strong {
  font-size: 1.4rem;
  overflow-wrap: anywhere;
}
.stat small {
  color: var(--text-muted);
  font-size: 0.8rem;
}
.stat small.up {
  color: var(--success);
}
</style>
