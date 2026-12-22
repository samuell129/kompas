// A reflection opens for reading (owner, 22 Dec, draft A): large text without boxes, Mark read, text size
// and Edit at the bottom. Editing is the old form, with Done back to reading.
import { act, fireEvent, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { GodItemScreen } from '../../src/god/GodItemScreen';
import { READING_SIZES, setReadingSize } from '../../src/god/readingSize';
import { fieldsOf, withRecords, type Records } from '../tasks/fixtures';

beforeEach(() => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 22, 8, 0) });
  setReadingSize(READING_SIZES[1]);
});
afterEach(() => jest.useRealTimers());

async function open(folder: Parameters<Records['create']>[0], type: string, fields: Record<string, unknown>, body: string) {
  let id = '';
  const Item = () => <GodItemScreen id={id} onBack={() => undefined} onOpen={() => undefined} />;
  const r = await withRecords(
    async (rec) => {
      id = await rec.create(folder, type, 'Greatness', { name: 'Greatness', ...fields } as never, body);
    },
    <Item />,
  );
  return { ...r, id };
}
const reflection = (body: string) => open('god/reflections', 'reflection', { kind: 'sermon', ref: 'Mark 9:35' }, body);

test('a reflection opens for reading, without form fields', async () => {
  await reflection('He sat down.');
  expect(screen.getByRole('header', { name: 'Greatness' })).toBeTruthy();
  for (const words of ['Sermon', 'Mark 9:35', '1 min to read']) expect(screen.getByText(words)).toBeTruthy();
  expect(screen.getByTestId('rich-editor').props).toMatchObject({ value: 'He sat down.', editable: false });
  expect(screen.queryByLabelText('Title')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Delete reflection' })).toBeNull();
});

test('Mark read writes today and can be taken back', async () => {
  const { store, id } = await reflection('He sat down.');
  await fireEvent.press(screen.getByRole('button', { name: 'Mark read' }));
  expect((await fieldsOf(store, id)).readOn).toBe('2026-12-22');
  await fireEvent.press(screen.getByRole('button', { name: /^Read on/ }));
  expect((await fieldsOf(store, id)).readOn).toBeUndefined();
});

test('Edit opens the form; Done shows the new text for reading', async () => {
  const { store, id } = await reflection('He sat down.');
  await fireEvent.press(screen.getByRole('button', { name: 'Edit' }));
  expect(screen.getByRole('button', { name: 'Delete reflection' })).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Text'), 'He stood up.');
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  await act(async () => jest.advanceTimersByTimeAsync(50));
  expect(screen.getByTestId('rich-editor').props.value).toBe('He stood up.');
  expect((await store.getAll()).find((x) => x.content.includes(`id: ${id}`))?.content).toContain('He stood up.');
});

test('an empty reflection opens in the form', async () => {
  await reflection('');
  expect(screen.getByLabelText('Text')).toBeTruthy();
});

test('Aa changes the text size within its limits', async () => {
  await reflection('He sat down.');
  expect(screen.queryByRole('button', { name: 'Larger text' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Text size' }));
  for (let n = 0; n < READING_SIZES.length; n++) await fireEvent.press(screen.getByRole('button', { name: 'Larger text' }));
  expect(screen.getByRole('button', { name: 'Larger text' }).props.accessibilityState).toMatchObject({ disabled: true });
  expect(screen.getByText(`${READING_SIZES[READING_SIZES.length - 1]} px`)).toBeTruthy();
});

test('other kinds still open as a form, and their text box grows with the text', async () => {
  await open('god/songs', 'song', {}, 'Lyrics');
  const box = screen.getByLabelText('Lyrics and chords');
  await fireEvent(box, 'contentSizeChange', { nativeEvent: { contentSize: { width: 300, height: 900 } } });
  expect(StyleSheet.flatten(screen.getByLabelText('Lyrics and chords').props.style).minHeight).toBeGreaterThanOrEqual(900);
  expect(screen.queryByRole('button', { name: 'Done' })).toBeNull();
});
