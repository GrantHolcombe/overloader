// What Pro costs and what Free includes. No imports, so the static pages' build (pages/values.ts)
// can load it: the legal pages quote these, so they can't drift from the app.
export type Interval = "month" | "year";

// What Stripe charges (prices with lookup keys pro_monthly and pro_yearly). Shown next to
// Subscribe and in the Terms, so change them together with Stripe.
export const PRICES: Record<Interval, { amount: number; label: string; per: string }> = {
  month: { amount: 2.99, label: "Monthly", per: "month" },
  year: { amount: 24, label: "Yearly", per: "year" },
};

/** Custom exercises on Free. Must match FREE_CUSTOM_EXERCISES in backend/app/plans.py (the
 *  pages build checks). */
export const FREE_CUSTOM_EXERCISES = 5;

export const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
export const price = (i: Interval) => `${money(PRICES[i].amount)}/${PRICES[i].per}`;
