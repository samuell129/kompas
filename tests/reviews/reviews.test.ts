import { stringify } from 'yaml';
import { createMemoryStore } from '../../src/store';
import { parseNote } from '../../src/model/note';
import { isFixedPath } from '../../src/model/paths';
import { mergeNote } from '../../src/sync/merge';
import { createReviewService, reviewPath, reviewWritten } from '../../src/reviews/reviews';

const T0 = new Date(2026, 11, 13, 9, 0);
const live = async (s: ReturnType<typeof createMemoryStore>) => (await s.getAll()).filter((r) => !r.deleted);
const fm = (fields: Record<string, unknown>) => `---\n${stringify(fields)}---\n`;

test('reviews/2026-W50.md is a fixed path; reviews/notes.md is not', () => {
  for (const k of ['2026-W50', '2026-12', '2026-Q4', '2026']) expect(isFixedPath(reviewPath(k))).toBe(true);
  expect(reviewPath('2026-W50')).toBe('reviews/2026-W50.md');
  expect(isFixedPath('reviews/notes.md')).toBe(false);
});

test('nothing is written until a field is set; the first update creates reviews/2026-W50.md with type review', async () => {
  const store = createMemoryStore();
  const reviews = createReviewService(store, () => T0);
  expect(await reviews.get('2026-W50')).toBeNull();
  await reviews.update('2026-W50', (f) => f);
  expect(await live(store)).toHaveLength(0);
  await reviews.update('2026-W50', (f) => ({ ...f, wentWell: 'Ran twice' }));
  const [r] = await live(store);
  expect(r.path).toBe('reviews/2026-W50.md');
  expect(parseNote(r.content)).toMatchObject({ type: 'review', extra: { wentWell: 'Ran twice' } });
  expect(await reviews.get('2026-W50')).toEqual({ fields: { wentWell: 'Ran twice' }, body: '' });
});

test('text on one device and a ticked focus item on the other merge into one file', () => {
  const base = fm({ id: 'r', type: 'review' });
  const local = fm({ id: 'r', type: 'review', wentWell: 'x' });
  const remote = fm({ id: 'r', type: 'review', 'focus-01A': 'Run', 'focusDone-01A': true });
  const r = mergeNote(base, local, remote);
  expect(r.ok).toBe(true);
  if (r.ok) expect(parseNote(r.content).extra).toMatchObject({ wentWell: 'x', 'focus-01A': 'Run', 'focusDone-01A': true });
});

test('reviewWritten: false for {} and blank text, true for text or a focus item', () => {
  expect(reviewWritten(null)).toBe(false);
  expect(reviewWritten({})).toBe(false);
  expect(reviewWritten({ wentWell: '   ' })).toBe(false);
  expect(reviewWritten({ wentWell: 'x' })).toBe(true);
  expect(reviewWritten({ 'focus-01A': 'Run' })).toBe(true);
});
