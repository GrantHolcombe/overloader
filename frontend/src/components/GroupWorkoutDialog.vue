<script setup lang="ts">
// Pick exercises from a day and group them as a workout. Each exercise brings all of its
// entries from that day. Everything is ticked to start, since a day is usually one session.
import { computed, ref, watch } from "vue";
import AppModal from "./AppModal.vue";
import type { EntryWithExercise } from "../lib/api";
import { formatShort } from "../lib/lifting";

const props = defineProps<{ open: boolean; entries: EntryWithExercise[]; busy?: boolean; error?: string }>();
const emit = defineEmits<{ save: [name: string, entryIds: number[]]; cancel: [] }>();

const name = ref("");
const picked = ref<Set<number>>(new Set());

const groups = computed(() => {
  const rows = new Map<number, { id: number; name: string; entries: EntryWithExercise[] }>();
  for (const e of props.entries) {
    const row = rows.get(e.exercise.id) ?? { id: e.exercise.id, name: e.exercise.name, entries: [] };
    row.entries.push(e);
    rows.set(e.exercise.id, row);
  }
  return [...rows.values()];
});

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    name.value = "";
    picked.value = new Set(groups.value.map((g) => g.id));
  },
);

function toggle(id: number) {
  const next = new Set(picked.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  picked.value = next;
}

const entryIds = computed(() =>
  groups.value.filter((g) => picked.value.has(g.id)).flatMap((g) => g.entries.map((e) => e.id)),
);
const valid = computed(() => name.value.trim() !== "" && entryIds.value.length > 0);
</script>

<template>
  <AppModal :open="open" title="Group into a workout" placement="top" :busy="busy" @close="emit('cancel')">
    <label class="label" for="group-name">Name</label>
    <input
      id="group-name"
      v-model="name"
      class="input"
      maxlength="60"
      placeholder="Push day, Legs…"
      enterkeyhint="done"
      @keydown.enter.prevent="valid && emit('save', name.trim(), entryIds)"
    />
    <fieldset class="picks">
      <legend class="label">Exercises</legend>
      <label v-for="g in groups" :key="g.id" class="pick">
        <input type="checkbox" :checked="picked.has(g.id)" @change="toggle(g.id)" />
        <span>
          {{ g.name }}
          <small class="muted">{{ g.entries.map(formatShort).join(", ") }}</small>
        </span>
      </label>
    </fieldset>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <template #actions>
      <button type="button" class="btn" :disabled="busy" @click="emit('cancel')">Cancel</button>
      <button type="button" class="btn btn-primary" :disabled="busy || !valid" @click="emit('save', name.trim(), entryIds)">
        {{ busy ? "Saving…" : "Group" }}
      </button>
    </template>
  </AppModal>
</template>

<style scoped>
.picks {
  border: 0;
  margin: 12px 0 0;
  padding: 0;
  display: grid;
  gap: 4px;
  max-height: 45vh;
  overflow-y: auto;
}
.pick {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 44px;
  cursor: pointer;
}
.pick input {
  width: 22px;
  height: 22px;
  accent-color: var(--accent);
  flex: none;
}
.pick small {
  display: block;
  font-size: 0.85rem;
}
</style>
