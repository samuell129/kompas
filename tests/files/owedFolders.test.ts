// The files of a deleted task go only once OneDrive has deleted the task: one that comes back (it was
// edited on another device meanwhile) keeps its files.
import { oweFolder, settleFolders } from '../../src/files/owedFolders';
import { createFakeGraph } from '../../src/graph/fakeGraph';
import { createRecordService } from '../../src/records/records';
import { createMemoryStore } from '../../src/store';
import { runSync } from '../../src/sync/syncEngine';
import { dismissFailed } from '../../src/ui/notice';

afterEach(() => dismissFailed());

async function deleted(synced: boolean) {
  const graph = createFakeGraph();
  const pc = createMemoryStore();
  const phone = createMemoryStore();
  const records = createRecordService(pc);
  const id = await records.create('tasks', 'task', 'Invoice', { title: 'Invoice', 'file-a': { name: 'a.pdf' } });
  const sync = (store = pc) => runSync({ store, graph, deviceTag: 'x' });
  if (synced) {
    await sync();
    await sync(phone);
  }
  const remove = jest.fn(async (_folder: string) => undefined);
  await oweFolder(pc, await records.remove(id), `files/tasks/${id}`);
  return { id, pc, phone, sync, records, remove, settle: () => settleFolders(pc, { remove }) };
}

test('the folder goes after the sync that deleted the task, once', async () => {
  const d = await deleted(true);
  await d.settle();
  expect(d.remove).not.toHaveBeenCalled(); // OneDrive still has the task
  await d.sync();
  await d.settle();
  await d.settle();
  expect(d.remove.mock.calls).toEqual([[`files/tasks/${d.id}`]]);
});

test('a task edited on the phone meanwhile comes back with its files', async () => {
  const d = await deleted(true);
  await createRecordService(d.phone).update(d.id, (f) => ({ ...f, priority: 'high' }));
  await d.sync(d.phone);
  await d.sync();
  await d.settle();
  expect((await d.pc.getAll()).some((r) => !r.deleted)).toBe(true);
  expect(d.remove).not.toHaveBeenCalled();
});

test('a task that was never synced: its folder goes at the next check', async () => {
  const d = await deleted(false);
  await d.settle();
  expect(d.remove).toHaveBeenCalledTimes(1);
});

test('a folder that could not be deleted is tried again', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  const d = await deleted(false);
  d.remove.mockRejectedValueOnce(new Error('Offline'));
  await d.settle();
  await d.settle();
  await d.settle();
  expect(d.remove).toHaveBeenCalledTimes(2);
  warn.mockRestore();
});

test('while the delete can still be undone the folder stays', async () => {
  const d = await deleted(false);
  const gone = { localId: 'x' } as never;
  await oweFolder(d.pc, gone, `files/tasks/${d.id}`, Date.now() + 60_000);
  await d.settle();
  expect(d.remove).not.toHaveBeenCalled();
  await oweFolder(d.pc, gone, `files/tasks/${d.id}`, Date.now() - 1);
  await d.settle();
  expect(d.remove).toHaveBeenCalledTimes(1);
});
