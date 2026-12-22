import { createMemoryStore } from '../../src/store';
import { createRecordService } from '../../src/records/records';
import { splitFrontmatter } from '../../src/model/note';

const TODAY = '2026-12-22';
const setUp = (now = new Date(2026, 11, 22, 9)) => {
  const store = createMemoryStore();
  const records = createRecordService(store, () => now);
  const live = async () =>
    (await store.getAll())
      .filter((x) => !x.deleted)
      .map((x) => ({ path: x.path, content: x.content, f: splitFrontmatter(x.content)!.fields as Record<string, any> }));
  const add = (fields: Record<string, unknown>, body = '') =>
    records.create('tasks', 'task', 'Water the plants', { title: 'Water the plants', status: 'open', ...fields }, body);
  return { store, records, live, add };
};

test('done makes the next one, with a clean start', async () => {
  const { records, live, add } = setUp();
  const id = await add(
    {
      due: '2026-12-24 18:00',
      planned: '2026-12-23',
      repeat: '1 week 4',
      priority: 'high',
      area: 'personal',
      'check-a': 'Kitchen',
      'checked-a': true,
      focusMinutes: 25,
      focusLast: TODAY,
      eventId: 'e1',
      eventCalendar: 'c1',
      minutes: 30,
      setsLog: ['x'],
    },
    'Not too much',
  );
  expect(await records.setTaskStatus(id, 'done', TODAY)).toEqual({ next: '2026-12-31', wasDone: false });
  const all = await live();
  expect(all).toHaveLength(2);
  const old = all.find((x) => x.f.id === id)!;
  expect(old.f).toMatchObject({ status: 'done', completed: TODAY, due: '2026-12-24 18:00' });
  const next = all.find((x) => x.f.id !== id)!;
  expect(next.f).toMatchObject({
    type: 'task',
    title: 'Water the plants',
    status: 'open',
    due: '2026-12-31 18:00',
    planned: '2026-12-30',
    repeat: '1 week 4',
    priority: 'high',
    area: 'personal',
    'check-a': 'Kitchen',
  });
  for (const k of ['completed', 'checked-a', 'focusMinutes', 'focusLast', 'eventId', 'eventCalendar', 'minutes', 'setsLog'])
    expect(next.f[k]).toBeUndefined();
  expect(next.content).toContain('Not too much');
});

test('done twice makes one next task', async () => {
  const { records, live, add } = setUp();
  const id = await add({ due: '2026-12-24', repeat: '1 week 4' });
  await records.setTaskStatus(id, 'done', TODAY);
  expect(await records.setTaskStatus(id, 'done', TODAY)).toEqual({ wasDone: true });
  expect(await live()).toHaveLength(2);
});

test('two devices that tick it offline make the same file', async () => {
  const a = setUp(new Date(2026, 11, 22, 9));
  const id = await a.add({ due: '2026-12-24', repeat: '1 week 4' });
  const b = setUp(new Date(2026, 11, 22, 17));
  for (const r of await a.store.getAll()) await b.store.put({ ...r });
  await a.records.setTaskStatus(id, 'done', TODAY);
  await b.records.setTaskStatus(id, 'done', TODAY);
  const next = async (x: typeof a) => (await x.live()).find((f) => f.f.id !== id)!;
  expect(await next(a)).toEqual(await next(b));
});

test('not done after all: the next one goes again if nothing was written in it', async () => {
  const { records, live, add } = setUp();
  const id = await add({ due: '2026-12-24', repeat: '1 week 4' });
  await records.setTaskStatus(id, 'done', TODAY);
  await records.setTaskStatus(id, 'waiting', TODAY);
  const all = await live();
  expect(all).toHaveLength(1);
  expect(all[0].f).toMatchObject({ id, status: 'waiting', repeat: '1 week 4' });
});

test('not done after all, with the next one already changed: that one stays and carries the repeat', async () => {
  const { records, live, add } = setUp();
  const id = await add({ due: '2026-12-24', repeat: '1 week 4' });
  await records.setTaskStatus(id, 'done', TODAY);
  const next = (await live()).find((x) => x.f.id !== id)!.f.id;
  await records.update(next, (f) => ({ ...f, priority: 'high' }));
  await records.setTaskStatus(id, 'open', TODAY);
  const all = await live();
  expect(all).toHaveLength(2);
  expect(all.find((x) => x.f.id === id)!.f.repeat).toBeUndefined();
  expect(all.find((x) => x.f.id === next)!.f.repeat).toBe('1 week 4');
});

test('a task that does not repeat, or whose rule is not readable, just gets done', async () => {
  const { records, live, add } = setUp();
  await records.setTaskStatus(await add({ due: '2026-12-24' }), 'done', TODAY);
  await records.setTaskStatus(await add({ due: '2026-12-24', repeat: 'sometimes' }), 'done', TODAY);
  expect(await live()).toHaveLength(2);
});

test('only this one: the same task moves to the next date', async () => {
  const { records, live, add } = setUp();
  const id = await add({ due: '2026-12-24', repeat: '1 week 4', status: 'active', 'check-a': 'Kitchen', 'checked-a': true });
  expect(await records.skipTask(id, TODAY)).toBe('2026-12-31');
  const all = await live();
  expect(all).toHaveLength(1);
  expect(all[0].f).toMatchObject({ id, status: 'open', due: '2026-12-31', 'check-a': 'Kitchen' });
  expect(all[0].f['checked-a']).toBeUndefined();
});

test('the series goes on through many weeks', async () => {
  const { records, live, add } = setUp();
  await add({ due: '2027-01-31', repeat: '1 month 31' });
  for (let i = 0; i < 3; i++) {
    const open = (await live()).find((x) => x.f.status === 'open')!.f;
    await records.setTaskStatus(open.id, 'done', open.due);
  }
  expect((await live()).find((x) => x.f.status === 'open')!.f.due).toBe('2027-04-30');
  const ids = (await live()).map((x) => x.f.id);
  expect(new Set(ids).size).toBe(4);
});
