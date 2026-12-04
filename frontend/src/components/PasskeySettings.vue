<script setup lang="ts">
// Settings > Passkeys: the account's passkeys (named after the device that made them), adding
// one on this device, renaming and removing. Removing one here stops it working everywhere.
import { onMounted, ref } from "vue";
import { api, type Passkey } from "../lib/api";
import { addPasskey, passkeysSupported } from "../lib/passkeys";
import AppModal from "./AppModal.vue";
import ConfirmDialog from "./ConfirmDialog.vue";

const canAdd = passkeysSupported();
const passkeys = ref<Passkey[]>([]);
const loaded = ref(false);
const busy = ref(false);
const error = ref("");

onMounted(async () => {
  try {
    passkeys.value = await api.passkeys();
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    loaded.value = true;
  }
});

// "Dec 3", with the year only when it isn't this year.
function shortDate(iso: string) {
  const date = new Date(iso);
  const year = date.getFullYear() === new Date().getFullYear() ? undefined : "numeric";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year });
}

function detail(p: Passkey) {
  const added = `Added ${shortDate(p.created_at)}`;
  return p.last_used_at ? `${added} · last used ${shortDate(p.last_used_at)}` : added;
}

async function add() {
  error.value = "";
  busy.value = true;
  try {
    const added = await addPasskey();
    if (added) passkeys.value = [...passkeys.value, added];
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}

// Rename
const renaming = ref<Passkey | null>(null);
const newName = ref("");
const renameError = ref("");
function askRename(p: Passkey) {
  renaming.value = p;
  newName.value = p.name;
  renameError.value = "";
}
async function rename() {
  const target = renaming.value;
  if (!target) return;
  busy.value = true;
  try {
    const saved = await api.renamePasskey(target.id, newName.value);
    passkeys.value = passkeys.value.map((p) => (p.id === saved.id ? saved : p));
    renaming.value = null;
  } catch (e) {
    renameError.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}

// Remove
const removing = ref<Passkey | null>(null);
async function remove() {
  const target = removing.value;
  if (!target) return;
  busy.value = true;
  error.value = "";
  try {
    await api.removePasskey(target.id);
    passkeys.value = passkeys.value.filter((p) => p.id !== target.id);
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
    removing.value = null;
  }
}
</script>

<template>
  <div class="passkeys">
    <span class="label section-title" id="passkeys-label">Passkeys</span>
    <ul v-if="passkeys.length" class="list" aria-labelledby="passkeys-label">
      <li v-for="p in passkeys" :key="p.id" class="list-row">
        <span class="grow">
          <strong>{{ p.name }}</strong>
          <small class="muted">{{ detail(p) }}</small>
        </span>
        <button type="button" class="btn btn-ghost" :aria-label="`Rename ${p.name}`" @click="askRename(p)">
          Rename
        </button>
        <button type="button" class="btn btn-ghost remove" :aria-label="`Remove ${p.name}`" @click="removing = p">
          Remove
        </button>
      </li>
    </ul>
    <button v-if="canAdd" type="button" class="btn btn-block" :disabled="busy || !loaded" @click="add">
      {{ busy && !renaming && !removing ? "Adding…" : "Add a passkey" }}
    </button>
    <p class="muted small">
      Sign in with Face ID, a fingerprint or your screen lock instead of an email code.
      <a href="/help/passkeys/">How passkeys work</a>
    </p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>

    <AppModal :open="!!renaming" title="Rename passkey" placement="top" :busy="busy" @close="renaming = null">
      <form id="rename-passkey" @submit.prevent="rename">
        <label class="label" for="passkey-name">Name</label>
        <input id="passkey-name" v-model="newName" class="input" maxlength="60" autocomplete="off" />
        <p v-if="renameError" class="error" role="alert">{{ renameError }}</p>
      </form>
      <template #actions>
        <button type="button" class="btn" :disabled="busy" @click="renaming = null">Cancel</button>
        <button type="submit" form="rename-passkey" class="btn btn-primary" :disabled="busy">Save</button>
      </template>
    </AppModal>

    <ConfirmDialog
      :open="!!removing"
      title="Remove passkey?"
      confirm-label="Remove"
      danger
      :busy="busy"
      @confirm="remove"
      @cancel="removing = null"
    >
      <p>
        <strong>{{ removing?.name }}</strong> stops working for PumpMap. You can still sign in with an
        email code, and add a passkey again any time.
      </p>
    </ConfirmDialog>
  </div>
</template>

<style scoped>
.section-title {
  font-size: 1rem;
  font-weight: 600;
  color: var(--text);
}
.list {
  margin-bottom: 8px;
}
.list-row {
  gap: 4px;
  padding-right: 4px;
}
.grow strong {
  display: block;
  overflow-wrap: anywhere;
}
.remove {
  color: var(--danger);
}
.small {
  font-size: 0.9rem;
  margin: 8px 0 0;
}
</style>
