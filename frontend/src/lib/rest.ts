// The rest timer between sets. One timer for the whole app: it keeps running while you move
// between exercises, and the logging form and the pill at the top of other screens both show it.
//
// It stores when the rest ends, not a ticking counter, so it's still right after the phone
// locks or the app is backgrounded (timers pause there; the clock doesn't). The end time is
// saved too, so a reload picks the countdown back up.
import { reactive } from "vue";

export const DEFAULT_REST = 120;
export const MIN_REST = 15;
export const MAX_REST = 900;
export const EXTRA_REST = 30;
/** How long "Rest done" stays up before the timer clears itself. */
export const DONE_SHOWN_MS = 60_000;

/** Common guidelines (NSCA / ACSM): endurance 30-60 s, muscle size 1-2 min, strength 2-5 min. */
export const REST_PRESETS = [
  { seconds: 45, hint: "Endurance" },
  { seconds: 90, hint: "Muscle size" },
  { seconds: 120, hint: "Default" },
  { seconds: 180, hint: "Strength" },
  { seconds: 300, hint: "Heavy strength" },
] as const;

/** Whole seconds left, rounded up so 0:00 only shows once the time is really up. */
export function remainingSeconds(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/** +30 s: on top of what's left, or from now if the rest already ended. */
export function extendedEnd(endsAt: number, now: number, seconds = EXTRA_REST): number {
  return Math.max(endsAt, now) + seconds * 1000;
}

/** 95 -> "1:35", 45 -> "0:45". */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** The user's interval, or the default for old sessions and bad values. */
export function restSecondsFor(user: { rest_seconds?: number } | null | undefined): number {
  const value = user?.rest_seconds;
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_REST;
  return Math.min(MAX_REST, Math.max(MIN_REST, Math.round(value)));
}

export type RestPhase = "idle" | "running" | "done";

export function phaseOf(endsAt: number | null, now: number): RestPhase {
  if (endsAt === null) return "idle";
  return now < endsAt ? "running" : "done";
}

// ---- The app's one timer ----

const KEY = "pumpmap.rest";

function loadEnd(): number | null {
  try {
    const value = Number(localStorage.getItem(KEY));
    // Only pick it back up if it's still running or recently done.
    if (value > 0 && Date.now() < value + DONE_SHOWN_MS) return value;
  } catch {
    // No storage (private mode, tests): start idle.
  }
  return null;
}

function saveEnd(value: number | null) {
  try {
    if (value === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, String(value));
  } catch {
    // Not fatal: a reload just loses the timer.
  }
}

export const rest = reactive({
  endsAt: null as number | null,
  now: Date.now(),
  /** The length of the current rest, for the progress bar. */
  total: DEFAULT_REST,
});

let ticker: ReturnType<typeof setInterval> | undefined;
let alerted = false;

function tick() {
  rest.now = Date.now();
  if (rest.endsAt === null) return stopTicking();
  if (rest.now >= rest.endsAt && !alerted) {
    alerted = true;
    effects.done();
  }
  if (rest.now >= rest.endsAt + DONE_SHOWN_MS) clearRest();
}

function startTicking() {
  if (ticker === undefined) ticker = setInterval(tick, 250);
  tick();
}

function stopTicking() {
  if (ticker !== undefined) clearInterval(ticker);
  ticker = undefined;
}

export function startRest(seconds: number) {
  rest.total = seconds;
  rest.endsAt = Date.now() + seconds * 1000;
  alerted = false;
  saveEnd(rest.endsAt);
  effects.started();
  startTicking();
}

export function addRest(seconds = EXTRA_REST) {
  if (rest.endsAt === null) return;
  const now = Date.now();
  if (now >= rest.endsAt) {
    // Adding to a finished rest starts a fresh short one.
    rest.total = seconds;
    alerted = false;
    effects.started();
  } else {
    rest.total += seconds;
  }
  rest.endsAt = extendedEnd(rest.endsAt, now, seconds);
  saveEnd(rest.endsAt);
  startTicking();
}

export function clearRest() {
  rest.endsAt = null;
  saveEnd(null);
  stopTicking();
  effects.stopped();
}

/** Picks up a timer saved before a reload. Called once at app start. */
export function resumeRest() {
  const saved = loadEnd();
  if (saved === null) return;
  rest.endsAt = saved;
  alerted = Date.now() >= saved; // already done: don't beep again on reload
  rest.total = Math.max(remainingSeconds(saved, Date.now()), 1);
  if (!alerted) effects.resumed();
  startTicking();
}

// ---- Phone side effects: keep the screen on, beep, vibrate. Swappable for tests. ----

export interface RestEffects {
  /** A tap started it: unlock sound, keep the screen on. */
  started(): void;
  /** Picked back up after a reload: no tap yet, so sound waits for the next one. */
  resumed(): void;
  done(): void;
  stopped(): void;
}

let audio: AudioContext | undefined;
let wakeLock: { release(): Promise<void> } | null = null;

async function lockScreen() {
  try {
    const nav = navigator as Navigator & {
      wakeLock?: { request(type: "screen"): Promise<{ release(): Promise<void> }> };
    };
    if (nav.wakeLock && !wakeLock) wakeLock = await nav.wakeLock.request("screen");
  } catch {
    // Not supported or refused (low battery): the countdown still works.
  }
}

function unlockScreen() {
  wakeLock?.release().catch(() => {});
  wakeLock = null;
}

function beep() {
  if (!audio) return;
  const at = audio.currentTime;
  for (const [offset, freq] of [
    [0, 880],
    [0.25, 1320],
  ]) {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, at + offset);
    gain.gain.exponentialRampToValueAtTime(0.4, at + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + offset + 0.2);
    osc.connect(gain).connect(audio.destination);
    osc.start(at + offset);
    osc.stop(at + offset + 0.22);
  }
}

/** Browsers only allow sound after a tap, so this runs inside one. */
function unlockAudio() {
  try {
    const Ctx = globalThis.AudioContext;
    if (Ctx) {
      audio ??= new Ctx();
      audio.resume().catch(() => {});
    }
  } catch {
    // No Web Audio: the on-screen alert still shows.
  }
}

export const browserEffects: RestEffects = {
  started() {
    unlockAudio();
    lockScreen();
  },
  resumed() {
    if (!audio) document.addEventListener("pointerdown", unlockAudio, { once: true });
    lockScreen();
  },
  done() {
    beep();
    // Android Chrome vibrates; iPhone web apps can't, and ignore it.
    (navigator as Navigator & { vibrate?: (p: number[]) => boolean }).vibrate?.([200, 100, 200]);
    unlockScreen();
  },
  stopped() {
    unlockScreen();
  },
};

const quietEffects: RestEffects = { started() {}, resumed() {}, done() {}, stopped() {} };

let effects: RestEffects = typeof window === "undefined" ? quietEffects : browserEffects;

/** Tests: swap the phone side effects for spies. */
export function setRestEffects(next: RestEffects) {
  effects = next;
}

// A wake lock is dropped when the page is hidden; take it again when the user comes back.
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && phaseOf(rest.endsAt, Date.now()) === "running") {
      wakeLock = null; // the browser already released it
      lockScreen();
      tick();
    }
  });
}
