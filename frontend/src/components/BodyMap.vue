<script setup lang="ts">
// Front and back body outline with each muscle group shaded by `heat` (0–1). Original artwork
// for this app: a smooth, symmetric silhouette (half drawn as curves, mirrored around x = 100)
// with simple mitten hands. Muscle regions are rough shapes clipped to the silhouette, so they
// follow its edges. One region per catalog group: Chest, Back, Legs, Shoulders, Arms, Core.
// Colors come from the theme tokens (light and dark). The list beside the map carries the same
// information in words, so the drawing is aria-hidden.
// A female figure is planned (board card "Heat map body: female figure"); add it as a second
// OUTLINE with the same region shapes.
const props = defineProps<{ heat: Record<string, number> }>();

const OUTLINE =
  "M100 8 C112 8 119 18 118 32 C118 43 114 50 110 55 C109 58 109 62 110 65 C116 71 127 72 137 76 C147 80 151 91 151 104 C152 122 153 140 154 158 C156 176 158 194 159 207 C163 214 165 228 161 238 C157 246 148 245 146 237 C144 228 146 216 147 208 C145 190 142 174 140 158 C138 140 137 124 134 112 C132 132 128 150 127 168 C127 186 132 200 133 216 C134 250 130 280 127 302 C125 316 130 332 129 352 C128 374 122 392 120 405 C123 415 126 424 120 429 C114 432 106 431 104 425 C103 417 106 409 106 400 C106 384 108 368 108 350 C108 332 106 318 106 305 C106 280 104 250 100 226 C96 250 94 280 94 305 C94 318 92 332 92 350 C92 368 94 384 94 400 C94 409 97 417 96 425 C94 431 86 432 80 429 C74 424 77 415 80 405 C78 392 72 374 71 352 C70 332 75 316 73 302 C70 280 66 250 67 216 C68 200 73 186 73 168 C72 150 68 132 66 112 C63 124 62 140 60 158 C58 174 55 190 53 208 C54 216 56 228 54 237 C52 245 43 246 39 238 C35 228 37 214 41 207 C42 194 44 176 46 158 C47 140 48 122 49 104 C49 91 53 80 63 76 C73 72 84 71 90 65 C91 62 91 58 90 55 C86 50 82 43 82 32 C81 18 88 8 100 8 Z";

// Region shapes for the right half; the left half is the same mirrored (scale(-1,1) at x=100).
const SHOULDER = "M128 74 C142 74 156 86 156 104 C156 112 150 116 142 114 C136 110 130 100 126 88 Z";
const UPPER_ARM = "M133 106 H160 V160 H133 Z";
const FOREARM = "M136 160 H166 V212 H136 Z";
const CHEST = "M101 80 C112 78 126 80 134 90 C136 100 133 110 126 114 C116 118 106 117 101 114 Z";
const ABS = "M101 116 C110 118 120 118 127 116 C130 140 130 160 127 186 C118 196 108 198 101 198 Z";
const THIGH_FRONT = "M100 208 H140 V306 H100 Z";
const LOWER_LEG = "M100 314 H140 V408 H100 Z";
const UPPER_BACK = "M100 62 C114 66 128 74 136 84 C138 100 136 114 132 126 C130 146 126 160 120 172 C112 176 106 176 100 176 Z";
const OBLIQUE_BACK = "M120 150 H134 V190 H118 Z";
const GLUTE = "M100 178 C114 176 130 186 134 204 C134 216 126 224 114 224 C106 224 100 220 100 214 Z";
const HAMSTRING = "M100 224 H140 V306 H100 Z";

let uid = 0;
const id = `body-${++uid}-${Math.random().toString(36).slice(2, 7)}`;

// Unshaded groups show the plain body color; any heat starts visibly above it.
const level = (group: string) => {
  const h = props.heat[group] ?? 0;
  return h > 0 ? 0.25 + 0.75 * h : 0;
};
</script>

<template>
  <div class="body-map" aria-hidden="true">
    <svg v-for="side in ['front', 'back'] as const" :key="side" viewBox="0 0 200 452" class="figure">
      <defs>
        <clipPath :id="`${id}-${side}`"><path :d="OUTLINE" /></clipPath>
      </defs>
      <path :d="OUTLINE" class="body" />
      <g :clip-path="`url(#${id}-${side})`">
        <template v-for="mirror in [false, true]" :key="String(mirror)">
          <g :transform="mirror ? 'translate(200 0) scale(-1 1)' : undefined">
            <path :d="SHOULDER" class="region" :style="{ '--o': level('Shoulders') }" />
            <path :d="UPPER_ARM" class="region" :style="{ '--o': level('Arms') }" />
            <path :d="FOREARM" class="region" :style="{ '--o': level('Arms') }" />
            <template v-if="side === 'front'">
              <path :d="CHEST" class="region" :style="{ '--o': level('Chest') }" />
              <path :d="ABS" class="region" :style="{ '--o': level('Core') }" />
              <path :d="THIGH_FRONT" class="region" :style="{ '--o': level('Legs') }" />
            </template>
            <template v-else>
              <path :d="UPPER_BACK" class="region" :style="{ '--o': level('Back') }" />
              <path :d="OBLIQUE_BACK" class="region" :style="{ '--o': level('Core') }" />
              <path :d="GLUTE" class="region" :style="{ '--o': level('Legs') }" />
              <path :d="HAMSTRING" class="region" :style="{ '--o': level('Legs') }" />
            </template>
            <path :d="LOWER_LEG" class="region" :style="{ '--o': level('Legs') }" />
          </g>
        </template>
        <!-- a few anatomy lines: the midline, ab rows / shoulder blades -->
        <path v-if="side === 'front'" d="M100 84 V196 M84 138 H116 M85 160 H115" class="detail" />
        <path v-else d="M100 66 V176 M82 100 C88 112 94 116 100 112 C106 116 112 112 118 100" class="detail" />
      </g>
      <path :d="OUTLINE" class="outline" />
      <text x="100" y="449" class="caption">{{ side === "front" ? "Front" : "Back" }}</text>
    </svg>
  </div>
</template>

<style scoped>
.body-map {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2px;
  min-width: 0;
}
.figure {
  width: 100%;
  height: auto;
}
.body {
  fill: var(--surface-2);
}
/* A region is the body color with the accent mixed in by the group's heat; the thin --surface
   stroke separates neighboring muscles. */
.region {
  fill: color-mix(in srgb, var(--accent) calc(var(--o, 0) * 100%), var(--surface-2));
  stroke: var(--surface);
  stroke-width: 1.5;
}
.detail {
  fill: none;
  stroke: var(--surface);
  stroke-width: 1.2;
  stroke-linecap: round;
  opacity: 0.8;
}
.outline {
  fill: none;
  stroke: var(--text-muted);
  stroke-width: 1.6;
  stroke-linejoin: round;
}
.caption {
  fill: var(--text-muted);
  font-size: 13px;
  text-anchor: middle;
}
</style>
