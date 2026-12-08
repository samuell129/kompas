import { parse, stringify } from 'yaml';
import { mergeNote } from '../../src/sync/merge';

const fm = (fields: Record<string, unknown>, body = '') => `---\n${stringify(fields)}---\n${body}`;
const fieldsOf = (text: string) => parse(/^---\r?\n([\s\S]*?)\r?\n---/.exec(text)![1]);
const base = { id: 'T1', type: 'task', title: 'Order parts', status: 'open', priority: 'normal', checklist: [{ text: 'a', done: false }] };

test('status changed on one device and checklist on the other: mergeNote keeps both', () => {
  const local = { ...base, status: 'done', completed: '2026-12-08' };
  const remote = { ...base, checklist: [{ text: 'a', done: true }] };
  const r = mergeNote(fm(base), fm(local), fm(remote));
  expect(r.ok).toBe(true);
  if (r.ok) expect(fieldsOf(r.content)).toMatchObject({ status: 'done', completed: '2026-12-08', checklist: [{ text: 'a', done: true }] });
});

test('description changed on one device and priority on the other: mergeNote keeps both', () => {
  const r = mergeNote(fm(base, 'old\n'), fm(base, 'new text\n'), fm({ ...base, priority: 'high' }, 'old\n'));
  expect(r.ok).toBe(true);
  if (r.ok) {
    expect(fieldsOf(r.content).priority).toBe('high');
    expect(r.content).toContain('new text');
  }
});
