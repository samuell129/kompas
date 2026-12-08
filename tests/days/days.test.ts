import { createMemoryStore } from '../../src/store';
import { parseNote } from '../../src/model/note';
import { createDayService, dayPath } from '../../src/days/days';

const T0 = new Date(2026, 11, 8, 8, 26);
const live = async (s: ReturnType<typeof createMemoryStore>) => (await s.getAll()).filter((r) => !r.deleted);

test('dayPath is days/<key>.md', () => expect(dayPath('2026-12-08')).toBe('days/2026-12-08.md'));

test('update creates days/2026-12-08.md with type day and the field', async () => {
  const store = createMemoryStore();
  const days = createDayService(store, () => T0);
  await days.update('2026-12-08', (f) => ({ ...f, weight: 80 }));
  const [r] = await live(store);
  expect(r.path).toBe('days/2026-12-08.md');
  expect(parseNote(r.content)).toMatchObject({ type: 'day', extra: { weight: 80 } });
  expect(parseNote(r.content).id).toBeTruthy();
  expect(r.dirty).toBe(true);
  expect(r.driveItemId).toBeNull();
});

test('a second update edits the same file, keeping other fields', async () => {
  const store = createMemoryStore();
  const days = createDayService(store, () => T0);
  await days.update('2026-12-08', (f) => ({ ...f, weight: 80 }));
  await days.update('2026-12-08', (f) => ({ ...f, sleep: 7 }));
  const rs = await live(store);
  expect(rs).toHaveLength(1);
  expect(parseNote(rs[0].content).extra).toEqual({ weight: 80, sleep: 7 });
});

test('get returns the fields, or null for a day with no file', async () => {
  const store = createMemoryStore();
  const days = createDayService(store, () => T0);
  expect(await days.get('2026-12-08')).toBeNull();
  await days.update('2026-12-08', (f) => ({ ...f, weight: 80 }));
  expect(await days.get('2026-12-08')).toEqual({ fields: { weight: 80 }, body: '' });
});

test('an unchanged update writes nothing', async () => {
  const store = createMemoryStore();
  const days = createDayService(store, () => T0);
  await days.update('2026-12-08', (f) => ({ ...f, weight: 80 }));
  let writes = 0;
  store.subscribe(() => writes++);
  await days.update('2026-12-08', (f) => ({ ...f, weight: 80 }));
  await days.update('2026-12-09', (f) => f);
  expect(writes).toBe(0);
  expect(await live(store)).toHaveLength(1);
});
