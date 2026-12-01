<script setup lang="ts">
// Front and back body outline with each muscle group shaded by `heat` (0–1). Original artwork
// for this app: simple symmetric shapes, one region per group in the catalog (Chest, Back, Legs,
// Shoulders, Arms, Core). Head, hands, hips and feet are neutral. Colors come from the theme
// tokens, so it works in light and dark; the list beside it carries the same information in
// words (the drawing is aria-hidden).
const props = defineProps<{ heat: Record<string, number> }>();

// Unshaded groups show the plain surface color; any heat starts visibly above it.
const opacity = (group: string) => {
  const h = props.heat[group] ?? 0;
  return h > 0 ? 0.25 + 0.75 * h : 0;
};
</script>

<template>
  <div class="body-map" aria-hidden="true">
    <svg v-for="side in ['front', 'back'] as const" :key="side" viewBox="0 0 160 356" class="figure">
      <!-- neutral parts -->
      <g class="neutral">
        <circle cx="80" cy="26" r="17" />
        <rect x="72" y="41" width="16" height="14" rx="4" />
        <circle cx="29" cy="196" r="7" />
        <circle cx="131" cy="196" r="7" />
        <path d="M56 164 H104 V178 Q80 192 56 178 Z" />
        <rect x="55" y="324" width="22" height="10" rx="5" />
        <rect x="83" y="324" width="22" height="10" rx="5" />
      </g>

      <!-- Shoulders: deltoid caps (front and rear) -->
      <g class="region" :style="{ '--o': opacity('Shoulders') }">
        <ellipse cx="45" cy="68" rx="15" ry="13" />
        <ellipse cx="115" cy="68" rx="15" ry="13" />
      </g>

      <!-- Arms: upper arms (biceps / triceps) and forearms -->
      <g class="region" :style="{ '--o': opacity('Arms') }">
        <rect x="27" y="80" width="16" height="50" rx="8" />
        <rect x="117" y="80" width="16" height="50" rx="8" />
        <rect x="22" y="134" width="15" height="54" rx="7" />
        <rect x="123" y="134" width="15" height="54" rx="7" />
      </g>

      <template v-if="side === 'front'">
        <!-- Chest: two pecs -->
        <g class="region" :style="{ '--o': opacity('Chest') }">
          <path d="M53 62 Q53 56 60 56 H78 V94 Q64 98 55 90 Q52 86 53 80 Z" />
          <path d="M107 62 Q107 56 100 56 H82 V94 Q96 98 105 90 Q108 86 107 80 Z" />
        </g>
        <!-- Core: abs and obliques -->
        <g class="region" :style="{ '--o': opacity('Core') }">
          <rect x="57" y="100" width="46" height="62" rx="12" />
        </g>
        <g class="lines">
          <path d="M80 102 V160 M60 120 H100 M60 140 H100" />
        </g>
        <!-- Legs: quads and shins/calves -->
        <g class="region" :style="{ '--o': opacity('Legs') }">
          <rect x="55" y="184" width="23" height="82" rx="11" />
          <rect x="82" y="184" width="23" height="82" rx="11" />
          <rect x="57" y="270" width="19" height="52" rx="9" />
          <rect x="84" y="270" width="19" height="52" rx="9" />
        </g>
      </template>

      <template v-else>
        <!-- Back: traps, lats and lower back in one region -->
        <g class="region" :style="{ '--o': opacity('Back') }">
          <path d="M60 56 H100 Q108 58 107 70 L101 128 Q98 150 92 160 H68 Q62 150 59 128 L53 70 Q52 58 60 56 Z" />
        </g>
        <g class="lines">
          <path d="M80 60 V158 M62 92 Q71 104 80 100 Q89 104 98 92" />
        </g>
        <!-- Legs: glutes, hamstrings and calves -->
        <g class="region" :style="{ '--o': opacity('Legs') }">
          <ellipse cx="68" cy="176" rx="13" ry="12" />
          <ellipse cx="92" cy="176" rx="13" ry="12" />
          <rect x="55" y="192" width="23" height="74" rx="11" />
          <rect x="82" y="192" width="23" height="74" rx="11" />
          <rect x="57" y="270" width="19" height="52" rx="9" />
          <rect x="84" y="270" width="19" height="52" rx="9" />
        </g>
        <!-- Core seen from behind: obliques at the sides of the waist -->
        <g class="region" :style="{ '--o': opacity('Core') }">
          <rect x="54" y="132" width="8" height="28" rx="4" />
          <rect x="98" y="132" width="8" height="28" rx="4" />
        </g>
      </template>

      <text x="80" y="352" class="caption">{{ side === "front" ? "Front" : "Back" }}</text>
    </svg>
  </div>
</template>

<style scoped>
.body-map {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  min-width: 0;
}
.figure {
  width: 100%;
  height: auto;
  overflow: visible;
}
.neutral {
  fill: var(--surface-2);
  stroke: var(--border);
  stroke-width: 1;
}
/* A region is the plain surface with the accent layered on top at the group's heat. */
.region > * {
  fill: color-mix(in srgb, var(--accent) calc(var(--o, 0) * 100%), var(--surface-2));
  stroke: var(--border);
  stroke-width: 1;
}
.lines {
  fill: none;
  stroke: var(--bg);
  stroke-opacity: 0.35;
  stroke-width: 1.5;
  stroke-linecap: round;
}
.caption {
  fill: var(--text-muted);
  font-size: 11px;
  text-anchor: middle;
  dominant-baseline: auto;
}
</style>
