import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { TasksScreen } from '../../src/tasks/TasksScreen';
import { clearUndo, dismissFailed } from '../../src/ui/notice';
import { NoticeHost } from '../../src/ui/NoticeHost';
import { addTask, fieldsOf, withRecords } from './fixtures';

afterEach(async () => {
  await act(async () => {
    clearUndo();
    dismissFailed();
  });
});

const ui = (
  <>
    <TasksScreen onOpenTask={jest.fn()} />
    <NoticeHost />
  </>
);

test('ticking a task offers Undo, which gives back the status it had', async () => {
  let id = '';
  const { store } = await withRecords(async (r) => {
    id = await addTask(r, 'Pay invoice', { status: 'waiting' });
  }, ui);
  await fireEvent.press(await screen.findByRole('checkbox', { name: /Pay invoice/ }));
  await waitFor(() => expect(screen.getByText('Done: Pay invoice')).toBeTruthy());
  expect((await fieldsOf(store, id)).status).toBe('done');
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  await waitFor(async () => expect((await fieldsOf(store, id)).status).toBe('waiting'));
  expect((await fieldsOf(store, id)).completed).toBeUndefined();
});

test('a tick that does not save says so and can be tried again', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  let id = '';
  const { store } = await withRecords(async (r) => {
    id = await addTask(r, 'Pay invoice');
  }, ui);
  const put = store.put;
  store.put = () => Promise.reject(new Error('disk full'));
  await fireEvent.press(await screen.findByRole('checkbox', { name: /Pay invoice/ }));
  await waitFor(() => expect(screen.getByText('Task not saved')).toBeTruthy());
  expect(screen.queryByText('Done: Pay invoice')).toBeNull();
  store.put = put;
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(async () => expect((await fieldsOf(store, id)).status).toBe('done'));
  warn.mockRestore();
});
