// Reflections, saved verses and study passages are edited in the notes' own editor (owner, 22 Dec, draft B): Rich text and Markdown, the
// shared page width (so Stretch works), with its title, kind, key verse and Mark read around the text.
import { act, fireEvent, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { GodItemScreen } from '../../src/god/GodItemScreen';
import { READING_SIZES, setReadingSize } from '../../src/god/readingSize';
import { PAGE_MAX } from '../../src/ui/pageWidth';
import { fieldsOf, withRecords, type MemoryStore, type Records } from '../tasks/fixtures';

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  Stack: { Screen: () => null },
  useFocusEffect: (fn: () => void | (() => void)) => jest.requireActual('react').useEffect(fn, [fn]),
}));

beforeEach(() => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 22, 8, 0) });
  setReadingSize(READING_SIZES[1]);
});
afterEach(() => jest.useRealTimers());

const back = jest.fn();
async function open(folder: Parameters<Records['create']>[0], type: string, fields: Record<string, unknown>, body: string) {
  let id = '';
  const Item = () => <GodItemScreen id={id} onBack={back} onOpen={() => undefined} />;
  const r = await withRecords(
    async (rec) => {
      id = await rec.create(folder, type, 'Greatness', { name: 'Greatness', ...fields }, body);
    },
    <Item />,
  );
  return { ...r, id };
}
const reflection = (body = 'He sat down.') => open('god/reflections', 'reflection', { kind: 'sermon', ref: 'Mark 9:35' }, body);
const fileOf = async (store: MemoryStore, id: string) => (await store.getAll()).find((x) => x.content.includes(`id: ${id}`));
const wait = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));

test('the text is typed straight into the notes’ rich text editor, and Markdown is one press away', async () => {
  const { store, id } = await reflection();
  const rich = await screen.findByTestId('rich-editor');
  expect(rich.props).toMatchObject({ value: 'He sat down.', editable: true });
  await fireEvent.changeText(rich, '# He stood up.');
  await wait(6000);
  const file = await fileOf(store, id);
  expect(file?.content).toContain('# He stood up.');
  expect(file?.path).toBe('god/reflections/greatness.md'); // not renamed after its first line, as a note would be
  await fireEvent.press(screen.getByRole('radio', { name: 'Markdown' }));
  expect(screen.getByDisplayValue('# He stood up.')).toBeTruthy();
});

test('the page is as wide as a note, so Stretch works', async () => {
  await reflection();
  expect(StyleSheet.flatten(screen.getByTestId('note-page').props.style).maxWidth).toBe(PAGE_MAX);
});

test('title, kind and key verse are saved; the last two sit behind one line', async () => {
  const { store, id } = await reflection();
  await fireEvent.changeText(await screen.findByLabelText('Title'), 'Serving');
  expect(screen.queryByLabelText('Key verse')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Sermon, Mark 9:35' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Topic' }));
  await fireEvent.changeText(screen.getByLabelText('Key verse'), 'Mark 10:45');
  await wait(600);
  expect(await fieldsOf(store, id)).toMatchObject({ name: 'Serving', kind: 'topic', ref: 'Mark 10:45' });
});

test('Mark read writes today and can be taken back', async () => {
  const { store, id } = await reflection();
  await fireEvent.press(await screen.findByRole('button', { name: 'Mark read' }));
  expect((await fieldsOf(store, id)).readOn).toBe('2026-12-22');
  await fireEvent.press(await screen.findByRole('button', { name: /^Read / }));
  expect((await fieldsOf(store, id)).readOn).toBeUndefined();
});

test('Aa changes the text size', async () => {
  await reflection();
  await fireEvent.press(await screen.findByRole('button', { name: 'Text size' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Larger text' }));
  expect(screen.getByText(`${READING_SIZES[2]} px`)).toBeTruthy();
});

test('a saved verse has the same page: theme and date behind one line, no Mark read', async () => {
  const { store, id } = await open(
    'god/verses',
    'verse',
    { name: 'Mark 9:35', ref: 'Mark 9:35', date: '2026-12-02' },
    '> Whoever wants to be first',
  );
  expect((await screen.findByTestId('rich-editor')).props.editable).toBe(true);
  expect(screen.getByLabelText('Name').props.value).toBe('Mark 9:35');
  expect(screen.queryByRole('button', { name: 'Mark read' })).toBeNull();
  // The reference is already the title: the line does not repeat it.
  await fireEvent.press(screen.getByRole('button', { name: '2 Dec' }));
  await fireEvent.changeText(screen.getByLabelText('Theme'), 'humility');
  await wait(600);
  expect(await fieldsOf(store, id)).toMatchObject({ ref: 'Mark 9:35', date: '2026-12-02', theme: 'humility' });
  expect(screen.getByRole('button', { name: '2 Dec, humility' })).toBeTruthy();
});

test('a study passage without a reference says what can be added', async () => {
  const { store, id } = await open('god/studies', 'study', {}, '');
  await fireEvent.press(await screen.findByRole('button', { name: 'Add reference' }));
  await fireEvent.changeText(screen.getByLabelText('Reference'), 'Jeremiah 29:10-14');
  await fireEvent.changeText(screen.getByTestId('rich-editor'), 'God plans peace.');
  await wait(6000);
  expect((await fieldsOf(store, id)).ref).toBe('Jeremiah 29:10-14');
  const file = await fileOf(store, id);
  expect(file?.content).toContain('God plans peace.');
  expect(file?.path).toBe('god/studies/greatness.md');
  expect(screen.getByRole('button', { name: 'Delete study passage' })).toBeTruthy();
});

test('other kinds still open as a form, and their text box grows with the text', async () => {
  await open('god/songs', 'song', {}, 'Lyrics');
  const box = screen.getByLabelText('Lyrics and chords');
  await fireEvent(box, 'contentSizeChange', { nativeEvent: { contentSize: { width: 300, height: 900 } } });
  expect(StyleSheet.flatten(screen.getByLabelText('Lyrics and chords').props.style).minHeight).toBeGreaterThanOrEqual(900);
});

test('a long title wraps instead of being cut, and Enter does not break it', async () => {
  const long = 'What greatness means when the first shall be last and servant of all';
  const { store, id } = await reflection();
  const title = await screen.findByLabelText('Title');
  expect(title.props.multiline).toBe(true);
  await fireEvent.changeText(title, `${long}\n`);
  // The unseen copy under the field gives it the height of the wrapped title.
  expect(screen.getByTestId('title-size', { includeHiddenElements: true })).toHaveTextContent(long);
  await wait(600);
  expect((await fieldsOf(store, id)).name).toBe(long);
});

const setlist = () => open('god/setlists', 'setlist', { date: '2026-10-16', band: 'Youth' }, 'Welcome everyone');

test('a setlist writes its notes in the notes’ editor, under its songs', async () => {
  const { store, id } = await setlist();
  const rich = await screen.findByTestId('rich-editor');
  expect(rich.props).toMatchObject({ value: 'Welcome everyone', editable: true });
  expect(screen.getByRole('button', { name: 'Add a song' })).toBeTruthy();
  await fireEvent.changeText(rich, '**Welcome** everyone');
  await wait(6000);
  expect((await fileOf(store, id))?.content).toContain('**Welcome** everyone');
  expect(screen.queryByRole('button', { name: 'Mark read' })).toBeNull();
});

test('a setlist’s date, place and band sit behind one line', async () => {
  const { store, id } = await setlist();
  await fireEvent.press(await screen.findByRole('button', { name: '16 Oct, Youth' }));
  await fireEvent.changeText(screen.getByLabelText('Place'), 'Olomouc');
  await wait(600);
  expect(await fieldsOf(store, id)).toMatchObject({ date: '2026-10-16', place: 'Olomouc', band: 'Youth' });
});
