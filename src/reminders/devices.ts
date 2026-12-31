/** A device that takes reminders, in the shared settings. */
export interface ReminderDevice {
  id: string;
  /** Its push address and the keys its messages are locked with. */
  to: string;
  p256dh: string;
  auth: string;
}

export const readDevices = (v: unknown): ReminderDevice[] =>
  (Array.isArray(v) ? v : []).filter((d) => d && [d.id, d.to, d.p256dh, d.auth].every((x) => typeof x === 'string' && x));
