import { Text } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { usePageGroup } from '../../src/ui/pageActions';
import { TaskScreen } from '../../src/tasks/TaskScreen';
import { addTask, fieldsOf, withRecords, type Records } from './fixtures';

beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 8, 12, 0) }));
afterEach(() => jest.useRealTimers());

const nav = { onBack: jest.fn(), onOpenTask: jest.fn(), onOpenRecord: jest.fn() };

/** The checklist as stored: one `check-<key>` field per item, `checked-<key>: true` when ticked. */
const checklistIn = (f: Record<string, unknown>) =>
  Object.keys(f)
    .filter((k) => k.startsWith('check-'))
    .sort()
    .map((k) => [f[k], f[`checked-${k.slice(6)}`] === true]);

async function open(seed: (r: Records) => Promise<string>) {
  let id = '';
  const out = await withRecords(
    async (r) => {
      id = await seed(r);
    },
    <TaskScreenById getId={() => id} />,
  );
  await waitFor(() => expect(screen.queryByText('This task is gone') ?? screen.getByLabelText('Title')).toBeTruthy());
  return { ...out, id };
}
function TaskScreenById({ getId }: { getId: () => string }) {
  return (
    <>
      <DeleteFromMenu />
      <TaskScreen id={getId()} {...nav} />
    </>
  );
}

/** Page actions are in the ⋯ menu, outside the page itself. */
function DeleteFromMenu() {
  const del = usePageGroup()?.actions.find((a) => a.label === 'Delete task');
  return del ? (
    <Text accessibilityRole="button" onPress={del.onPress}>
      Delete task
    </Text>
  ) : null;
}

test('switching to Done sets completed; back to In progress removes it', async () => {
  const { store, id } = await open((r) => addTask(r, 'Order parts'));
  await fireEvent.press(screen.getByRole('radio', { name: 'Done' }));
  await waitFor(async () => expect(await fieldsOf(store, id)).toMatchObject({ status: 'done', completed: '2026-12-08' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'In progress' }));
  await waitFor(async () => expect(await fieldsOf(store, id)).toMatchObject({ status: 'active' }));
  expect((await fieldsOf(store, id)).completed).toBeUndefined();
});

test('typing a description and leaving at once saves it', async () => {
  const { store, view, id } = await open((r) => addTask(r, 'Order parts'));
  await fireEvent.changeText(screen.getByLabelText('Description'), 'Two hinges');
  await view.unmount();
  await waitFor(async () => {
    const r = (await store.getAll()).find((x) => x.content.includes(id))!;
    expect(r.content).toContain('Two hinges');
  });
});

test('checklist: add two items, tick one, shows "1 of 2"', async () => {
  const { store, id } = await open((r) => addTask(r, 'Order parts'));
  for (const text of ['Hinges', 'Screws']) {
    await fireEvent.changeText(screen.getByLabelText('Add to checklist'), text);
    await fireEvent(screen.getByLabelText('Add to checklist'), 'submitEditing');
    await waitFor(() => expect(screen.getByRole('checkbox', { name: text })).toBeTruthy());
  }
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Hinges' }));
  await waitFor(() => expect(screen.getByText('1 of 2')).toBeTruthy());
  expect(checklistIn(await fieldsOf(store, id))).toEqual([
    ['Hinges', true],
    ['Screws', false],
  ]);
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Screws' }));
  await act(async () => {
    await new Promise((r) => setTimeout(r, 5100)); // the Undo time
  });
  await waitFor(async () => expect(checklistIn(await fieldsOf(store, id))).toEqual([['Hinges', true]]));
});

test('adding a dependency that makes a loop is refused with "That would make a loop"', async () => {
  let b = '';
  const { store, id } = await open(async (r) => {
    const a = await addTask(r, 'Task A');
    b = await addTask(r, 'Task B', { dependsOn: [a] });
    await r.update(a, (f) => f); // keep A as the opened task
    return a;
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Depends on: Nothing' }));
  await fireEvent.changeText(screen.getByLabelText('Search Depends on'), 'task b');
  await fireEvent.press(await screen.findByRole('button', { name: 'Choose Task B' }));
  expect(await screen.findByText('That would make a loop')).toBeTruthy();
  expect((await fieldsOf(store, id)).dependsOn).toBeUndefined();
  expect(b).toBeTruthy();
});

test('a dependency on an open task shows "Waiting for …"; Blocks lists the tasks that wait for this one', async () => {
  await open(async (r) => {
    const parts = await addTask(r, 'Order parts', { due: '2026-12-10' });
    const fit = await addTask(r, 'Fit parts', { dependsOn: [parts], planned: '2026-12-09' });
    await addTask(r, 'Paint', { dependsOn: [fit] });
    return fit;
  });
  expect(screen.getByText('Waiting for Order parts')).toBeTruthy();
  expect(screen.getByText('Planned to start before Order parts is due')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Open Paint' }));
  expect(nav.onOpenTask).toHaveBeenCalled();
});

test('a task whose project was deleted opens and shows no project', async () => {
  await open(async (r) => {
    const p = await r.create('projects', 'project', 'Kitchen', { name: 'Kitchen' });
    const id = await addTask(r, 'Order parts', { project: p, linked: 'NO-SUCH-ID' });
    await r.remove(p);
    return id;
  });
  expect(screen.queryByText('Kitchen')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Project: None' }));
  expect(screen.getByLabelText('Search Project')).toBeTruthy();
  expect(screen.getByText('Nothing linked yet.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'New link' }));
  expect(screen.getByLabelText('Search Linked')).toBeTruthy();
});

test('an unknown id shows "Opening…" first, then "This task is gone"', async () => {
  await withRecords(async () => undefined, <TaskScreen id="NOPE" {...nav} />);
  expect(screen.getByText('Opening…')).toBeTruthy();
  expect(await screen.findByText('This task is gone', {}, { timeout: 2000 })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(nav.onBack).toHaveBeenCalled();
});

test('Delete then Undo keeps the file; Delete and waiting 5 s removes it', async () => {
  const { store, id } = await open((r) => addTask(r, 'Order parts'));
  await fireEvent.press(screen.getByRole('button', { name: 'Delete task' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  await act(async () => jest.advanceTimersByTime(6000));
  expect((await fieldsOf(store, id)).title).toBe('Order parts');
  await fireEvent.press(screen.getByRole('button', { name: 'Delete task' }));
  await act(async () => jest.advanceTimersByTime(5500));
  await waitFor(async () => expect(await fieldsOf(store, id)).toEqual({}));
  expect(nav.onBack).toHaveBeenCalled();
});

test('a pause after a space keeps the space in the title box (final review I-1)', async () => {
  const { store, id } = await open((r) => addTask(r, 'Old title'));
  const box = screen.getByLabelText('Title');
  await fireEvent(box, 'focus');
  await fireEvent.changeText(box, 'Buy ');
  await act(async () => {
    await new Promise((r) => setTimeout(r, 600));
  });
  await waitFor(async () => expect((await fieldsOf(store, id)).title).toBe('Buy'));
  expect(screen.getByLabelText('Title').props.value).toBe('Buy ');
});

test('a long title wraps in its field (Phase 6); a line break typed or pasted becomes a space', async () => {
  const { store, id } = await open((r) => addTask(r, 'Old title'));
  const box = screen.getByLabelText('Title');
  expect(box.props.multiline).toBe(true);
  expect(box.props.submitBehavior).toBe('blurAndSubmit');
  await fireEvent(box, 'focus');
  await fireEvent.changeText(box, 'Call Petr\nabout the kitchen');
  expect(screen.getByLabelText('Title').props.value).toBe('Call Petr about the kitchen');
  await act(async () => jest.advanceTimersByTime(1000));
  await waitFor(async () => expect((await fieldsOf(store, id)).title).toBe('Call Petr about the kitchen'));
});

test('two quick checklist ticks are both kept (final review I-4)', async () => {
  const { store, id } = await open((r) => addTask(r, 'Order parts', { 'check-01A': 'Hinges', 'check-01B': 'Screws' }));
  const a = screen.getByRole('checkbox', { name: 'Hinges' });
  const b = screen.getByRole('checkbox', { name: 'Screws' });
  // The second tap comes before the first one's save has reached the screen.
  // Both taps inside one act(): two overlapping act() calls (Promise.all of fireEvent.press) left
  // React's test queue broken, so the next test in this file rendered nothing.
  await act(async () => {
    a.props.onClick();
    b.props.onClick();
  });
  await waitFor(async () =>
    expect(checklistIn(await fieldsOf(store, id))).toEqual([
      ['Hinges', true],
      ['Screws', true],
    ]),
  );
});

test('priority and area say what they are, as the fields below do', async () => {
  await open((r) => addTask(r, 'Order parts'));
  expect(screen.getByText('Priority')).toBeTruthy();
  expect(screen.getByText('Area')).toBeTruthy();
});
