// The workout timer's signals on the web (spec 8.12): a beep through Web Audio, vibration where the
// browser has it (iPhone Safari has none: skipped silently), and the screen kept on (Wake Lock,
// through expo-keep-awake). The phone app uses cues.native.ts.
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

const TAG = 'kompas-workout';

type AudioCtor = typeof AudioContext;

// One sound context for the whole workout. iPhone Safari keeps a context silent unless it was
// started (or resumed) inside a tap, and the beeps come from the timer, so every tap on the
// workout's buttons calls unlockAudio.
let shared: AudioContext | null = null;
function context(): AudioContext | null {
  if (shared) return shared;
  const Ctor: AudioCtor | undefined =
    typeof window === 'undefined'
      ? undefined
      : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext);
  shared = Ctor ? new Ctor() : null;
  return shared;
}

/** Call from a tap: lets the later beeps sound on iPhone Safari. */
export function unlockAudio() {
  try {
    const ctx = context();
    if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => undefined);
  } catch {
    // no sound here
  }
}

/** n short beeps (880 Hz); a longer one with `long`. */
export function beep(n = 1, long = false) {
  try {
    const ctx = context();
    if (!ctx) return;
    if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
    const len = long ? 0.45 : 0.18;
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      o.connect(g);
      g.connect(ctx.destination);
      const t0 = ctx.currentTime + i * (len + 0.04);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
      o.start(t0);
      o.stop(t0 + len + 0.02);
    }
  } catch {
    // no sound: the clock still shows the time
  }
}

export function buzz(n = 1) {
  try {
    navigator.vibrate?.(n > 1 ? [120, 80, 120] : 150);
  } catch {
    // no vibration here
  }
}

/** Keeps the screen on while a workout runs (where the browser allows it). */
export function keepAwake(on: boolean) {
  (on ? activateKeepAwakeAsync(TAG) : deactivateKeepAwake(TAG)).catch(() => undefined);
}
