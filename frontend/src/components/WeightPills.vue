<script setup lang="ts">
// One-tap weights under the weight field (values from lib/weights.ts). The one matching the
// current weight shows as pressed. Steppers stay for fine-tuning.
import { formatWeight, type Unit } from "../lib/lifting";

defineProps<{ values: number[]; current: number; unit: Unit; label?: string }>();
const emit = defineEmits<{ pick: [weight: number] }>();
</script>

<template>
  <div v-if="values.length" class="pills" role="group" :aria-label="label ?? 'Quick-pick weight'">
    <button
      v-for="w in values"
      :key="w"
      type="button"
      class="chip"
      :aria-pressed="w === current"
      :aria-label="`Set weight to ${formatWeight(w, unit)}`"
      @click="emit('pick', w)"
    >
      {{ w.toLocaleString(undefined, { maximumFractionDigits: 2 }) }}
    </button>
  </div>
</template>

<style scoped>
.pills {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
  margin-top: 8px;
}
.chip {
  min-height: 40px;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}
</style>
