// Stage 8: Money's data files are made the first time something is saved, and found after that.
import { createMemoryStore } from '../../src/store';
import { createRecordService } from '../../src/records/records';
import { splitFrontmatter } from '../../src/model/note';

test('ensure makes money/<name>.md once with its fields, then gives the same id', async () => {
  const store = createMemoryStore();
  const records = createRecordService(store, () => new Date(2026, 11, 17, 8, 0));
  const id = await records.ensure('money', 'money', 'stocks', { kind: 'stocks' });
  expect(await records.ensure('money', 'money', 'stocks', { kind: 'other' })).toBe(id);
  const all = await store.getAll();
  expect(all.map((r) => r.path)).toEqual(['money/stocks.md']);
  expect(splitFrontmatter(all[0].content)?.fields).toMatchObject({ id, type: 'money', kind: 'stocks' });
  expect(all[0].dirty).toBe(true);
});

test('ensure finds a file synced from the other device (any case) and gives it an id when it has none', async () => {
  const store = createMemoryStore();
  const records = createRecordService(store);
  await store.put({
    localId: 'x',
    driveItemId: 'd1',
    path: 'Money/Transactions/2026-12.md',
    content: '---\nkind: transactions\n---\n',
    baseContent: null,
    remoteETag: null,
    remoteCTag: null,
    dirty: false,
    pendingRename: null,
    deleted: false,
  });
  const id = await records.ensure('money/transactions', 'money', '2026-12', {});
  const [r] = await store.getAll();
  expect(splitFrontmatter(r.content)?.fields).toMatchObject({ id, kind: 'transactions' });
  expect(await records.ensure('money/transactions', 'money', '2026-12', {})).toBe(id);
});
