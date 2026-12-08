import { Pressable, Text } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { useNewTask, type NewTaskPrefill } from '../../src/tasks/NewTask';
import { RecordPicker } from '../../src/records/RecordPicker';
import { addTask, fieldsOf, withRecords } from './fixtures';
import { splitFrontmatter } from '../../src/model/note';

beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 8, 12, 0) }));
afterEach(() => jest.useRealTimers());

let created: string | null = null;
function Opener({ prefill }: { prefill?: NewTaskPrefill }) {
  const open = useNewTask();
  return (
    <Pressable accessibilityRole="button" onPress={() => open(prefill, (id) => (created = id))}>
      <Text>Open dialog</Text>
    </Pressable>
  );
}

async function openDialog(prefill?: NewTaskPrefill, seed: Parameters<typeof withRecords>[0] = async () => undefined) {
  created = null;
  const out = await withRecords(seed, <Opener prefill={prefill} />);
  await fireEvent.press(screen.getByText('Open dialog'));
  return out;
}

const createButton = () => screen.getByRole('button', { name: 'Create' });

test('Create is disabled while the title is empty', async () => {
  await openDialog();
  expect(createButton().props.accessibilityState.disabled).toBe(true);
  await fireEvent.changeText(screen.getByLabelText('Title'), '   ');
  expect(createButton().props.accessibilityState.disabled).toBe(true);
  await fireEvent.changeText(screen.getByLabelText('Title'), 'Order parts');
  expect(createButton().props.accessibilityState.disabled).toBe(false);
});

test('creating "Order parts" with project, area work, priority high, due 2026-12-10 14:00, 60 min saves those fields', async () => {
  let kitchen = '';
  const { store } = await openDialog(undefined, async (r) => {
    kitchen = await r.create('projects', 'project', 'Kitchen', { name: 'Kitchen', status: 'active' });
  });
  await fireEvent.changeText(screen.getByLabelText('Title'), 'Order parts');
  await fireEvent.changeText(screen.getByLabelText('Search Project'), 'kitch');
  await fireEvent.press(await screen.findByRole('button', { name: 'Choose Kitchen' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Work' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'High' }));
  await fireEvent.changeText(screen.getByLabelText('Due date'), '2026-12-10');
  await fireEvent(screen.getByLabelText('Due date'), 'blur');
  await fireEvent.changeText(screen.getByLabelText('Due time'), '14:00');
  await fireEvent(screen.getByLabelText('Due time'), 'blur');
  await fireEvent.press(screen.getByRole('button', { name: '1 h' }));
  await fireEvent.press(createButton());
  await waitFor(() => expect(created).not.toBeNull());
  expect(await fieldsOf(store, created!)).toMatchObject({
    type: 'task',
    title: 'Order parts',
    status: 'open',
    project: kitchen,
    area: 'work',
    priority: 'high',
    due: '2026-12-10 14:00',
    duration: 60,
  });
  expect(screen.queryByLabelText('Title')).toBeNull(); // closed
});

test('a prefill from the Inbox fills title, body and source', async () => {
  const { store } = await openDialog({ title: 'example.com', body: 'https://example.com/a', source: 'https://example.com/a' });
  expect(screen.getByLabelText('Title').props.value).toBe('example.com');
  await fireEvent.press(createButton());
  await waitFor(() => expect(created).not.toBeNull());
  const r = (await store.getAll()).find((x) => x.path.startsWith('tasks/'))!;
  const split = splitFrontmatter(r.content)!;
  expect(split.fields).toMatchObject({ title: 'example.com', source: 'https://example.com/a' });
  expect(split.body.trim()).toBe('https://example.com/a');
});

test('the picker finds a project by a word of its name and the note "Shopping" by its first line', async () => {
  const onChange = jest.fn();
  const { service, store } = await withRecords(async (r) => {
    await r.create('projects', 'project', 'Kitchen remodel', { name: 'Kitchen remodel' });
    await addTask(r, 'Unrelated');
  }, <RecordPicker label="Linked" value={undefined} onChange={onChange} folders={['notes', 'projects', 'tasks']} />);
  const note = await service.createNote();
  await service.saveBody(note.localId, '# Shopping\nmilk');
  await fireEvent.changeText(screen.getByLabelText('Search Linked'), 'remodel');
  await fireEvent.press(await screen.findByRole('button', { name: 'Choose Kitchen remodel' }));
  expect(onChange).toHaveBeenLastCalledWith(expect.stringMatching(/^[0-9A-Z]{26}$/));
  await fireEvent.changeText(screen.getByLabelText('Search Linked'), 'shop');
  await fireEvent.press(await screen.findByRole('button', { name: 'Choose Shopping' }));
  // The note had no id: choosing it gave it one, and that id is what is linked.
  const saved = (await store.getAll()).find((x) => x.localId === note.localId)!;
  const id = splitFrontmatter(saved.content)!.fields.id;
  expect(id).toMatch(/^[0-9A-Z]{26}$/);
  await waitFor(() => expect(onChange).toHaveBeenLastCalledWith(id));
});
