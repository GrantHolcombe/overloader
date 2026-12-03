<script setup lang="ts">
// In place of a Pro section on a free account: one line saying what it is, and a way to see Pro.
// Taps that would open a Pro feature use the upgrade dialog instead (askPro in lib/pro.ts).
defineProps<{ feature: string; detail: string }>();
</script>

<template>
  <section class="card locked">
    <span class="tag">Pro</span>
    <strong>{{ feature }}</strong>
    <p class="muted">{{ detail }}</p>
    <RouterLink to="/pro" class="btn btn-block">See Pro</RouterLink>
  </section>
</template>

<style scoped>
.locked {
  display: grid;
  gap: 6px;
  justify-items: start;
  padding: 14px;
  margin-bottom: 16px;
}
.locked p {
  margin: 0 0 6px;
}
</style>
