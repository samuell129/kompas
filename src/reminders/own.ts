import type { RecordFields } from '../records/records';

/** The fields after the task's date changed: a time picked for its reminder, or one put off, belonged to the old date. */
export function withoutOwn(f: RecordFields): RecordFields {
  if (f.remindAt === undefined && f.remind !== 'own') return f;
  return { ...f, remindAt: undefined, remind: f.remind === 'own' ? undefined : f.remind };
}
