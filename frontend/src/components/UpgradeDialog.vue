<script setup lang="ts">
// The one upgrade prompt, shown when a free account taps a Pro feature (askPro() in
// lib/pro.ts). Gentle: it names what was tapped, says what Pro costs, and "Not now" is the
// default focus. Mounted once in App.vue.
import { useRouter } from "vue-router";
import AppModal from "./AppModal.vue";
import { closeUpgrade, price, upgrade } from "../lib/pro";

const router = useRouter();

function seePro() {
  closeUpgrade();
  router.push("/pro");
}
</script>

<template>
  <AppModal :open="upgrade.feature !== null" title="Part of Pro" @close="closeUpgrade">
    <p>
      <strong>{{ upgrade.feature }}</strong> {{ upgrade.feature?.endsWith("s") ? "are" : "is" }} part of
      PumpMap Pro, from {{ price("month") }} or {{ price("year") }}.
    </p>
    <p class="muted">Logging and your whole history stay free either way.</p>
    <template #actions>
      <button type="button" class="btn" autofocus @click="closeUpgrade">Not now</button>
      <button type="button" class="btn btn-primary" @click="seePro">See Pro</button>
    </template>
  </AppModal>
</template>
