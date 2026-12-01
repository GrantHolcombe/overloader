<script setup lang="ts">
// "Acute load": the body outline shaded by how recently each muscle group was trained
// (fading over FADE_DAYS), with the same information as a list for anyone who can't rely on the
// colors. Pro in the plan; ungated until billing (ROADMAP.md).
//
// Shown in the week summary and on a workout page, measured as of `asOf` (YYYY-MM-DD): the end
// of the week shown (today for this week), or the workout's day. Entries after that day don't
// count.
import { computed, ref, watch } from "vue";
import BodyMap from "./BodyMap.vue";
import { api } from "../lib/api";
import { dayRange, formatDay, shiftDay, today } from "../lib/lifting";
import { agoLabel, FADE_DAYS, muscleHeat, type SummaryEntry } from "../lib/summary";

// Show or hide the body map (the list always shows); remembered on this device.
const SHOW_KEY = "overloader.heatmap";
function readShown() {
  try {
    return localStorage.getItem(SHOW_KEY) !== "hidden";
  } catch {
    return true;
  }
}
const shown = ref(readShown());
function toggle() {
  shown.value = !shown.value;
  try {
    localStorage.setItem(SHOW_KEY, shown.value ? "shown" : "hidden");
  } catch {
    // Storage blocked: it just won't be remembered.
  }
}

const props = defineProps<{ asOf: string }>();
const isToday = computed(() => props.asOf >= today());
const day = computed(() => (isToday.value ? today() : props.asOf));

const entries = ref<SummaryEntry[]>([]);
const loaded = ref(false);

watch(
  day,
  async (asOf) => {
    try {
      const [from] = dayRange(shiftDay(asOf, -FADE_DAYS));
      const [, to] = dayRange(asOf);
      const rows = await api.logsBetween(from, to);
      if (asOf === day.value) entries.value = rows; // ignore a slower, older answer
    } catch {
      // Offline with nothing cached: the card just doesn't show.
      entries.value = [];
    } finally {
      loaded.value = true;
    }
  },
  { immediate: true },
);

const heat = computed(() => muscleHeat(entries.value, day.value));
const shading = computed(() => Object.fromEntries(heat.value.map((h) => [h.group, h.intensity])));
// Most recent first, then the rest in body order.
const rows = computed(() =>
  [...heat.value].sort((a, b) => (a.daysAgo ?? 99) - (b.daysAgo ?? 99)),
);
</script>

<template>
  <section v-if="loaded && entries.length" class="card heat" aria-labelledby="heat-title">
    <div class="head">
      <h2 id="heat-title">
        Acute load
        <small v-if="!isToday" class="as-of">as of {{ formatDay(day) }}</small>
      </h2>
      <button
        type="button"
        class="toggle"
        :aria-pressed="shown"
        :aria-label="shown ? 'Hide body map' : 'Show body map'"
        :title="shown ? 'Hide body map' : 'Show body map'"
        @click="toggle"
      >
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <circle cx="12" cy="4.5" r="2.5" />
          <path d="M7 8.5h10a1.5 1.5 0 0 1 1.5 1.7l-.8 5a1 1 0 0 1-1 .8H16l-.6 5.5a1.2 1.2 0 0 1-1.2 1H9.8a1.2 1.2 0 0 1-1.2-1L8 16h-.7a1 1 0 0 1-1-.8l-.8-5A1.5 1.5 0 0 1 7 8.5Z" />
        </svg>
      </button>
    </div>
    <div class="layout" :class="{ 'no-map': !shown }">
      <BodyMap v-if="shown" :heat="shading" />
      <ul class="groups">
        <li v-for="h in rows" :key="h.group" :class="{ idle: h.intensity === 0 }">
          <span class="swatch" :style="{ '--o': h.intensity ? 0.25 + 0.75 * h.intensity : 0 }" aria-hidden="true" />
          <span class="name">{{ h.group }}</span>
          <small>{{ agoLabel(h.daysAgo, isToday) }}{{ h.viaFullBody && h.intensity ? " (full body)" : "" }}</small>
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
  margin: 0;
  flex: 1;
}
.as-of {
  font-size: 0.8rem;
  font-weight: 400;
  margin-left: 6px;
}
.head {
  margin-bottom: 8px;
}
/* Icon toggle: a small figure, accent when the map shows, muted when hidden. 44 px target. */
.toggle {
  all: unset;
  cursor: pointer;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  margin: -10px 0;
  color: var(--text-muted);
}
.toggle svg {
  fill: currentColor;
}
.toggle[aria-pressed="true"] {
  color: var(--accent);
}
.toggle:focus-visible {
  outline: 3px solid var(--accent);
  border-radius: 6px;
}
.layout {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
  gap: 12px;
  align-items: center;
}
/* Without the map, the list runs in two columns across the card. */
.no-map {
  grid-template-columns: 1fr;
}
.no-map .groups {
  grid-template-columns: 1fr 1fr;
  column-gap: 12px;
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
