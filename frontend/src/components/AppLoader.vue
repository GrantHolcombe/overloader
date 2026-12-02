<script setup lang="ts">
// Full-screen loader: a dark overlay with the logo's barbell climbing up through its arrows in
// three steps, looping (drawn from public/favicon.svg, no new artwork). Shown only for loads
// slower than SHOW_AFTER_MS (lib/loading.ts). With reduced motion, the logo pulses gently instead.
import { watch } from "vue";
import { loaderVisible } from "../lib/loading";

// Screen readers: the page is busy while it shows.
watch(loaderVisible, (on) => document.body.setAttribute("aria-busy", String(on)));
</script>

<template>
  <Transition name="fade">
    <div v-if="loaderVisible" class="loader" role="status" aria-label="Loading">
      <svg viewBox="0 0 512 512" width="96" height="96" aria-hidden="true">
        <rect width="512" height="512" rx="112" fill="#1e2127" />
        <path class="arrow top" d="M176 176 L256 112 L336 176" />
        <path class="arrow bottom" d="M176 400 L256 336 L336 400" />
        <g class="weight" fill="#ff7a1a">
          <rect x="96" y="196" width="40" height="120" rx="10" />
          <rect x="376" y="196" width="40" height="120" rx="10" />
          <rect x="56" y="216" width="32" height="80" rx="8" />
          <rect x="424" y="216" width="32" height="80" rx="8" />
          <rect x="136" y="242" width="240" height="28" rx="6" />
        </g>
      </svg>
      <span class="sr-only">Loading</span>
    </div>
  </Transition>
</template>

<style scoped>
.loader {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: grid;
  place-items: center;
  background: rgb(10 11 14 / 0.72);
  backdrop-filter: blur(2px);
}
svg {
  border-radius: 22px;
  box-shadow: 0 10px 40px rgb(0 0 0 / 0.45);
  overflow: hidden;
}
.arrow {
  fill: none;
  stroke: #fff;
  stroke-width: 28;
  stroke-linecap: round;
  stroke-linejoin: round;
  opacity: 0.35;
}
/* The barbell steps up: below the bottom arrow, the middle, past the top arrow; then again.
   Each arrow lights up as the weight passes it. */
.weight {
  animation: climb 1.5s cubic-bezier(0.3, 1.4, 0.5, 1) infinite;
}
.arrow.bottom {
  animation: light-bottom 1.5s steps(1) infinite;
}
.arrow.top {
  animation: light-top 1.5s steps(1) infinite;
}
@keyframes climb {
  0%,
  20% {
    transform: translateY(110px);
  }
  33%,
  53% {
    transform: translateY(0);
  }
  66%,
  86% {
    transform: translateY(-112px);
  }
  100% {
    transform: translateY(-112px);
    opacity: 0;
  }
}
@keyframes light-bottom {
  0%,
  33% {
    opacity: 1;
  }
  34%,
  100% {
    opacity: 0.35;
  }
}
@keyframes light-top {
  0%,
  65% {
    opacity: 0.35;
  }
  66%,
  100% {
    opacity: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  .weight,
  .arrow.bottom,
  .arrow.top {
    animation: none;
  }
  .arrow.top {
    opacity: 1;
  }
  svg {
    animation: pulse 1.6s ease-in-out infinite;
  }
  @keyframes pulse {
    50% {
      opacity: 0.6;
    }
  }
}
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.15s;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
