<script setup lang="ts">
// Home, once, right after an email-code sign-in on a device that can make passkeys, for
// accounts with none yet: "Sign in faster next time". Not now isn't asked again on this device;
// Settings > Passkeys can always add one.
import { onMounted, ref } from "vue";
import { api } from "../lib/api";
import { addPasskey, deviceCanMakePasskeys, dismissOffer, takeOffer, unlockName } from "../lib/passkeys";

const state = ref<"hidden" | "offer" | "adding" | "added">("hidden");
const error = ref("");
const unlock = unlockName();

onMounted(async () => {
  if (!takeOffer() || !(await deviceCanMakePasskeys())) return;
  try {
    if ((await api.passkeys()).length === 0) state.value = "offer";
  } catch {
    // Offline or the server's busy: skip it this time.
  }
});

async function add() {
  error.value = "";
  state.value = "adding";
  try {
    if (await addPasskey()) {
      dismissOffer();
      state.value = "added";
      return;
    }
  } catch (e) {
    error.value = (e as Error).message;
  }
  state.value = "offer";
}

function notNow() {
  dismissOffer();
  state.value = "hidden";
}
</script>

<template>
  <section v-if="state !== 'hidden'" class="card offer" aria-labelledby="passkey-offer-title">
    <template v-if="state === 'added'">
      <h2 id="passkey-offer-title">Passkey added</h2>
      <p class="muted">Next time, tap Sign in with a passkey or pick it from the email field.</p>
      <button type="button" class="btn btn-ghost" @click="state = 'hidden'">Done</button>
    </template>
    <template v-else>
      <h2 id="passkey-offer-title">Sign in faster next time with {{ unlock }}?</h2>
      <p class="muted">
        Add a passkey and skip the email code on this device. Your face or fingerprint never leaves
        it.
      </p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <div class="actions">
        <button type="button" class="btn btn-ghost" :disabled="state === 'adding'" @click="notNow">
          Not now
        </button>
        <button type="button" class="btn btn-primary" :disabled="state === 'adding'" @click="add">
          {{ state === "adding" ? "Adding…" : "Add a passkey" }}
        </button>
      </div>
    </template>
  </section>
</template>

<style scoped>
.offer {
  margin-bottom: 16px;
}
.offer h2 {
  color: var(--text);
  font-size: 1.05rem;
  margin: 0;
}
.offer p {
  margin: 6px 0 0;
}
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 12px;
}
</style>
