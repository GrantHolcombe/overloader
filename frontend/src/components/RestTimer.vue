<script setup lang="ts">
// The rest timer. On the logging form it's one compact row next to "Log it": a "Rest 2:00"
// button, then the countdown with +30 s and Clear. As a pill (top of other screens) it only
// shows while a rest is running or just finished. The interval itself lives in Settings.
import { computed } from "vue";
import {
  addRest,
  clearRest,
  EXTRA_REST,
  formatClock,
  phaseOf,
  remainingSeconds,
  rest,
  restSecondsFor,
  startRest,
} from "../lib/rest";
import { session } from "../lib/session";

const props = withDefaults(defineProps<{ pill?: boolean }>(), { pill: false });

const interval = computed(() => restSecondsFor(session.user));
const phase = computed(() => phaseOf(rest.endsAt, rest.now));
const left = computed(() => (rest.endsAt === null ? 0 : remainingSeconds(rest.endsAt, rest.now)));
const progress = computed(() =>
  phase.value === "running" ? Math.min(1, left.value / Math.max(1, rest.total)) : 0,
);
const shown = computed(() => !props.pill || phase.value !== "idle");
</script>

<template>
  <div v-if="shown" class="rest" :class="[phase, { pill }]" role="group" aria-label="Rest timer">
    <button
      v-if="phase === 'idle'"
      type="button"
      class="btn btn-block"
      @click="startRest(interval)"
    >
      Rest {{ formatClock(interval) }}
    </button>
    <template v-else>
      <div class="time">
        <span v-if="phase === 'running'" role="timer" :aria-label="`Rest, ${formatClock(left)} left`">
          <span class="muted">Rest</span> {{ formatClock(left) }}
        </span>
        <strong v-else>Rest done</strong>
        <span class="bar" aria-hidden="true"><span :style="{ transform: `scaleX(${progress})` }" /></span>
      </div>
      <button type="button" class="btn" :aria-label="`Add ${EXTRA_REST} seconds`" @click="addRest()">
        +{{ EXTRA_REST }} s
      </button>
      <button type="button" class="btn" aria-label="Clear the rest timer" @click="clearRest">Clear</button>
    </template>
    <!-- Screen readers hear the end once, not every second of the countdown. -->
    <span class="sr-only" aria-live="polite">{{ phase === "done" ? "Rest done" : "" }}</span>
  </div>
</template>

<style scoped>
.rest {
  display: flex;
  align-items: center;
  gap: 8px;
}
.time {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 6px;
  font-size: 1.25rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.bar {
  display: block;
  height: 4px;
  border-radius: 2px;
  background: var(--surface-2);
  overflow: hidden;
}
.bar > span {
  display: block;
  height: 100%;
  background: var(--accent);
  transform-origin: left;
  transition: transform 0.25s linear;
}
.done .time {
  color: var(--accent);
}
.pill {
  position: sticky;
  /* Below the status bar on an iPhone home-screen app, not under it. */
  top: calc(env(safe-area-inset-top) + 8px);
  z-index: 5;
  margin: 0 0 12px;
  padding: 6px 6px 6px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
}
.pill .time {
  font-size: 1.05rem;
}
.pill.done {
  border-color: var(--accent);
}
.pill .btn {
  min-height: 40px;
}
@media (prefers-reduced-motion: reduce) {
  .bar > span {
    transition: none;
  }
}
</style>
