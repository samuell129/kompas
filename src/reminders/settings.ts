// What reminds, in the shared settings.
export type Before = 'at' | '10m' | '1h';
export interface ReminderSettings {
  /** Tasks with a time remind by themselves. */
  tasks: boolean;
  before: Before;
  /** The message with the day's tasks. */
  morning: boolean;
  at: string;
}
export const DEFAULT_REMINDERS: ReminderSettings = { tasks: true, before: 'at', morning: true, at: '07:30' };

export const BEFORE: readonly { value: Before; label: string }[] = [
  { value: 'at', label: 'At the time' },
  { value: '10m', label: '10 minutes before' },
  { value: '1h', label: '1 hour before' },
];

export function readReminders(v: unknown): ReminderSettings {
  const f = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>;
  const d = DEFAULT_REMINDERS;
  return {
    tasks: typeof f.tasks === 'boolean' ? f.tasks : d.tasks,
    before: BEFORE.find((b) => b.value === f.before)?.value ?? d.before,
    morning: typeof f.morning === 'boolean' ? f.morning : d.morning,
    at: typeof f.at === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(f.at) ? f.at : d.at,
  };
}
