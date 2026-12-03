<script setup lang="ts">
// Go Pro: what Pro adds, monthly or yearly, and Subscribe (Stripe Checkout). Stripe sends the
// browser back to Settings, which waits for the webhook to switch the plan on.
import { computed, ref } from "vue";
import BackButton from "../components/BackButton.vue";
import { api } from "../lib/api";
import { LEGAL } from "../lib/legal";
import { PRICES, PRO_FEATURES, YEARLY_SAVING, price, renewalNote, type Interval } from "../lib/pro";
import { session } from "../lib/session";

const interval = ref<Interval>("year");
const busy = ref(false);
const error = ref("");
const user = computed(() => session.user);
const onPro = computed(() => user.value?.plan === "pro");
const canBuy = computed(() => user.value?.billing_enabled === true && !onPro.value);

async function subscribe() {
  busy.value = true;
  error.value = "";
  try {
    const { url } = await api.checkout(interval.value);
    location.assign(url);
  } catch (e) {
    error.value = (e as Error).message;
    busy.value = false;
  }
}
</script>

<template>
  <main>
    <header class="topbar">
      <BackButton />
      <h1>PumpMap Pro</h1>
    </header>

    <section class="stack">
      <p class="lede">Insight on top of your log. Logging and your whole history stay free.</p>

      <ul class="features card">
        <li v-for="f in PRO_FEATURES" :key="f">{{ f }}</li>
      </ul>

      <template v-if="onPro">
        <p class="card">You're on Pro. Thanks for supporting PumpMap.</p>
        <RouterLink to="/settings" class="btn btn-block">Plan and billing in Settings</RouterLink>
      </template>

      <template v-else-if="canBuy">
        <div class="segmented plans" role="group" aria-label="Billing period">
          <button
            v-for="i in ['year', 'month'] as const"
            :key="i"
            type="button"
            :aria-pressed="interval === i"
            @click="interval = i"
          >
            {{ PRICES[i].label }}
            <small>{{ price(i) }}<template v-if="i === 'year'"> · save {{ YEARLY_SAVING }}%</template></small>
          </button>
        </div>

        <div>
          <p class="renews" data-testid="renewal-terms">{{ renewalNote(interval) }}</p>
          <button type="button" class="btn btn-primary btn-block" :disabled="busy" @click="subscribe">
            {{ busy ? "Opening checkout…" : `Subscribe, ${price(interval)}` }}
          </button>
          <p class="muted small">
            Payment is handled by Stripe. See the <a :href="LEGAL.terms">Terms</a> and
            <a :href="LEGAL.refunds">Refunds and cancellation</a>.
          </p>
        </div>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
      </template>

      <p v-else class="muted">Pro isn't available to buy yet. Everything is open in the meantime.</p>
    </section>
  </main>
</template>

<style scoped>
.lede {
  margin: 0;
  font-size: 1.05rem;
}
.features {
  margin: 0;
  padding: 14px 14px 14px 34px;
  display: grid;
  gap: 8px;
}
.plans button {
  display: grid;
  min-height: 60px;
  line-height: 1.25;
}
.plans small {
  font-size: 0.8rem;
  font-weight: 500;
}
.small {
  font-size: 0.85rem;
}
/* The auto-renewal terms: full-strength text right above Subscribe, not fine print. */
.renews {
  margin: 0 0 10px;
  padding: 10px 12px;
  border-left: 3px solid var(--accent);
  background: var(--surface-2);
  border-radius: 8px;
  font-size: 0.95rem;
}
</style>
