import { parse, stringify } from 'yaml';
import { mergeNote } from '../../src/sync/merge';

const fm = (fields: Record<string, unknown>, body = '') => `---\n${stringify(fields)}---\n${body}`;
const fieldsOf = (text: string) => parse(/^---\r?\n([\s\S]*?)\r?\n---/.exec(text)![1]);
const base = { id: 'T1', type: 'task', title: 'Order parts', status: 'open', priority: 'normal', 'check-01A': 'a', 'check-01B': 'b' };

test('status changed on one device and checklist on the other: mergeNote keeps both', () => {
  const local = { ...base, status: 'done', completed: '2026-12-08' };
  const remote = { ...base, 'checked-01A': true };
  const r = mergeNote(fm(base), fm(local), fm(remote));
  expect(r.ok).toBe(true);
  if (r.ok) expect(fieldsOf(r.content)).toMatchObject({ status: 'done', completed: '2026-12-08', 'checked-01A': true });
});

test('description changed on one device and priority on the other: mergeNote keeps both', () => {
  const r = mergeNote(fm(base, 'old\n'), fm(base, 'new text\n'), fm({ ...base, priority: 'high' }, 'old\n'));
  expect(r.ok).toBe(true);
  if (r.ok) {
    expect(fieldsOf(r.content).priority).toBe('high');
    expect(r.content).toContain('new text');
  }
});

test('each device ticks a different checklist item and adds one: one file with all of it, no conflict', () => {
  const local = { ...base, 'checked-01A': true, 'check-01C': 'c' };
  const remote = { ...base, 'checked-01B': true, 'check-01D': 'd' };
  const r = mergeNote(fm(base), fm(local), fm(remote));
  expect(r.ok).toBe(true);
  if (r.ok) expect(fieldsOf(r.content)).toMatchObject({ 'checked-01A': true, 'checked-01B': true, 'check-01C': 'c', 'check-01D': 'd' });
});
