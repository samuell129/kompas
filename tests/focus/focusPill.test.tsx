import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { FocusPill, TOAST_ABOVE_PILL } from '../../src/focus/FocusPill';
import { start } from '../../src/focus/focus';
import { UndoToast } from '../../src/ui/UndoToast';
import { FocusProvider, focusStorage } from '../../src/focus/FocusProvider';
import { TaskRow } from '../../src/tasks/TaskRow';
import { toTask } from '../../src/tasks/task';
import { useRecordList } from '../../src/records/useRecords';
import { addTask, fieldsOf, withRecords } from '../tasks/fixtures';

const MIN = 60_000;
let clock = 0;
const now = () => clock;

beforeEach(() => {
  clock = new Date(2026, 11, 8, 9, 0).getTime();
  focusStorage.save(null);
});

function Rows() {
  const tasks = useRecordList('tasks').map(toTask);
  return (
    <>
      {tasks.map((task) => (
        <TaskRow key={task.id} task={task} now={new Date(clock)} onOpen={() => undefined} />
      ))}
    </>
  );
}

const opened: string[] = [];
const ui = (
  <FocusProvider now={now}>
    <Rows />
    <FocusPill onOpen={(id) => opened.push(id)} />
  </FocusProvider>
);

test('the play button starts 25:00 and the title opens the task', async () => {
  let id = '';
  await withRecords(async (r) => void (id = await addTask(r, 'Write report')), ui);
  await fireEvent.press(await screen.findByLabelText('Focus on Write report'));
  expect(screen.getByText('25:00')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Open focus task Write report'));
  expect(opened).toContain(id);
});

test('a stored running timer read back after a "reload" shows the right remaining time', async () => {
  const first = await withRecords(async (r) => void (await addTask(r, 'Write report')), ui);
  await fireEvent.press(await screen.findByLabelText('Focus on Write report'));
  first.view.unmount();
  clock += 10 * MIN + 30_000;
  await withRecords(async (r) => void (await addTask(r, 'Write report')), ui);
  expect(await screen.findByText('14:30')).toBeTruthy();
});

test('Stop adds the minutes to focusMinutes once and sets focusLast; a second Stop adds nothing', async () => {
  let id = '';
  const { store } = await withRecords(async (r) => void (id = await addTask(r, 'Write report', { focusMinutes: 3 })), ui);
  await fireEvent.press(await screen.findByLabelText('Focus on Write report'));
  clock += 12.5 * MIN;
  const stop = screen.getByLabelText('Stop');
  await fireEvent.press(stop);
  await fireEvent.press(stop);
  await screen.findByLabelText('Focus on Write report');
  const f = await fieldsOf(store, id);
  expect(f.focusMinutes).toBe(15);
  expect(f.focusLast).toBe('2026-12-08');
  expect(screen.queryByLabelText('Stop')).toBeNull();
});

test('Mark done sets status done and adds the minutes', async () => {
  let id = '';
  const { store } = await withRecords(async (r) => void (id = await addTask(r, 'Write report')), ui);
  await fireEvent.press(await screen.findByLabelText('Focus on Write report'));
  clock += 7 * MIN;
  await fireEvent.press(screen.getByLabelText('Stop and mark done'));
  await screen.findByRole('checkbox', { checked: true });
  const f = await fieldsOf(store, id);
  expect(f.status).toBe('done');
  expect(f.completed).toBe('2026-12-08');
  expect(f.focusMinutes).toBe(7);
});

test('starting another timer stops the first and adds its minutes', async () => {
  let a = '';
  const { store } = await withRecords(async (r) => {
    a = await addTask(r, 'Write report');
    await addTask(r, 'Call bank');
  }, ui);
  await fireEvent.press(await screen.findByLabelText('Focus on Write report'));
  clock += 4 * MIN;
  await fireEvent.press(screen.getByLabelText('Focus on Call bank'));
  expect(screen.getByLabelText('Open focus task Call bank')).toBeTruthy();
  await screen.findByLabelText('Focus on Write report');
  expect((await fieldsOf(store, a)).focusMinutes).toBe(4);
});

test('the Undo toast sits above the focus pill while a timer runs (final review I-5)', async () => {
  focusStorage.save(start('x', 'Write report', clock));
  await withRecords(async () => undefined, (
    <FocusProvider now={now}>
      <UndoToast message="Task deleted" onUndo={() => undefined} onDone={() => undefined} />
    </FocusProvider>
  ));
  expect(screen.getByTestId('undo-toast')).toHaveStyle({ bottom: TOAST_ABOVE_PILL });
});

test('without a timer the Undo toast keeps its place', async () => {
  await withRecords(async () => undefined, (
    <FocusProvider now={now}>
      <UndoToast message="Task deleted" onUndo={() => undefined} onDone={() => undefined} />
    </FocusProvider>
  ));
  expect(screen.getByTestId('undo-toast')).toHaveStyle({ bottom: 110 });
});

test('two tabs: Stop in one, then Stop in the other adds the minutes once (final review I-6)', async () => {
  let id = '';
  const tab = (
    <FocusProvider now={now}>
      <FocusPill onOpen={() => undefined} />
    </FocusProvider>
  );
  const { store } = await withRecords(async (r) => {
    id = await addTask(r, 'Write report');
    focusStorage.save(start(id, 'Write report', clock)); // both tabs load this timer
  }, (
    <>
      {tab}
      {tab}
    </>
  ));
  clock += 6 * MIN;
  const [stopA, stopB] = screen.getAllByLabelText('Stop');
  await fireEvent.press(stopA);
  await fireEvent.press(stopB);
  await waitFor(async () => expect((await fieldsOf(store, id)).focusMinutes).toBe(6));
  await new Promise((r) => setTimeout(r, 50));
  expect((await fieldsOf(store, id)).focusMinutes).toBe(6);
});
