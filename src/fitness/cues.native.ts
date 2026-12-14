// The workout timer's signals on the phone (spec 8.12): no sound of its own, so a beep is a haptic
// tap (a long one is a "success" pattern); the screen is kept on with expo-keep-awake.
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

const TAG = 'kompas-workout';

/** The phone needs no unlocking (haptics only). */
export function unlockAudio() {}

export function beep(n = 1, long = false) {
  if (long) {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    return;
  }
  for (let i = 0; i < n; i++) setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined), i * 200);
}

export function buzz(n = 1) {
  beep(n);
}

export function keepAwake(on: boolean) {
  (on ? activateKeepAwakeAsync(TAG) : deactivateKeepAwake(TAG)).catch(() => undefined);
}
