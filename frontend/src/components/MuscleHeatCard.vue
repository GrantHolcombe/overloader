<script setup lang="ts">
// "Trained recently": the body outline shaded by how recently each muscle group was trained
// (fading over FADE_DAYS), with the same information as a list for anyone who can't rely on the
// colors. Pro in the plan; ungated until billing (ROADMAP.md). Taps through to the week summary.
import { computed, onMounted, ref } from "vue";
import BodyMap from "./BodyMap.vue";
import { api } from "../lib/api";
import { dayRange, shiftDay, today } from "../lib/lifting";
import { agoLabel, FADE_DAYS, muscleHeat, type SummaryEntry } from "../lib/summary";

const entries = ref<SummaryEntry[]>([]);
const loaded = ref(false);

onMounted(async () => {
  try {
    const day = today();
    const [from] = dayRange(shiftDay(day, -FADE_DAYS));
    const [, to] = dayRange(day);
    entries.value = await api.logsBetween(from, to);
  } catch {
    // Offline with nothing cached: the card just doesn't show.
  } finally {
    loaded.value = true;
  }
});

const heat = computed(() => muscleHeat(entries.value, today()));
const shading = computed(() => Object.fromEntries(heat.value.map((h) => [h.group, h.intensity])));
// Most recent first, then the rest in body order.
const rows = computed(() =>
  [...heat.value].sort((a, b) => (a.daysAgo ?? 99) - (b.daysAgo ?? 99)),
);
</script>

<template>
  <section v-if="loaded && entries.length" class="card heat" aria-labelledby="heat-title">
    <div class="head">
      <h2 id="heat-title">Trained recently</h2>
      <RouterLink to="/summary" class="link">This week ›</RouterLink>
    </div>
    <div class="layout">
      <BodyMap :heat="shading" />
      <ul class="groups">
        <li v-for="h in rows" :key="h.group" :class="{ idle: h.intensity === 0 }">
          <span class="swatch" :style="{ '--o': h.intensity ? 0.25 + 0.75 * h.intensity : 0 }" aria-hidden="true" />
          <span class="name">{{ h.group }}</span>
          <small>{{ agoLabel(h.daysAgo) }}{{ h.viaFullBody && h.intensity ? " (full body)" : "" }}</small>
        </li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.heat {
  margin-top: 16px;
  padding: 12px 14px;
}
.head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}
.head h2 {
  margin: 0 0 8px;
}
.link {
  color: var(--accent);
  font-size: 0.9rem;
  font-weight: 600;
  text-decoration: none;
  padding: 8px 0 8px 8px;
}
.layout {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
  gap: 12px;
  align-items: center;
}
.groups {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 6px;
}
.groups li {
  display: grid;
  grid-template-columns: 12px 1fr;
  column-gap: 8px;
  align-items: center;
}
.swatch {
  grid-row: span 2;
  width: 12px;
  height: 12px;
  border-radius: 3px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--accent) calc(var(--o, 0) * 100%), var(--surface-2));
}
.name {
  font-weight: 600;
  font-size: 0.95rem;
  line-height: 1.2;
}
.groups small {
  color: var(--text-muted);
  font-size: 0.8rem;
  line-height: 1.2;
}
.idle .name {
  color: var(--text-muted);
  font-weight: 400;
}
</style>
