// The phone's format bar in the note editor: when it shows, and what its buttons do in Rich text and Markdown.
jest.mock('expo-router', () => ({ useFocusEffect: () => undefined }));
const mockPhone = { on: true };
jest.mock('../../src/ui/keyboardInset', () => ({ isPhoneLike: () => mockPhone.on, useKeyboardInset: () => 0 }));
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { NotesProvider } from '../../src/notes/NotesContext';
import { NoteEditor } from '../../src/notes/NoteEditor';
import { createNotesService } from '../../src/notes/notesService';
import * as loader from '../../src/notes/rich/richEditorLoader';
import { createMemoryStore } from '../../src/store';

const { execCalls } = loader as unknown as { execCalls: [unknown, boolean][] };

async function open(extra: Record<string, unknown> = {}) {
  const store = createMemoryStore();
  const service = createNotesService(store, 'pc');
  const r = await service.createNote(extra);
  await service.saveBody(r.localId, '# Plan\nthree things');
  await render(
    <NotesProvider value={{ store, service }}>
      <NoteEditor localId={r.localId} onDeleted={() => undefined} />
    </NotesProvider>,
  );
  return screen.findByTestId('rich-editor');
}
const button = (name: string) => screen.getAllByRole('button', { name })[0];
const bar = () => screen.queryByTestId('format-bar');
beforeEach(() => {
  mockPhone.on = true;
  execCalls.length = 0;
});

test('the bar shows only while the text is typed in, and only on a phone', async () => {
  const input = await open();
  expect(bar()).toBeNull();
  await fireEvent(input, 'focus');
  expect(bar()).toBeTruthy();
  await fireEvent(input, 'blur');
  expect(bar()).toBeNull();
  mockPhone.on = false;
  await fireEvent(input, 'focus');
  expect(bar()).toBeNull();
});

test('rich text: a tap formats and keeps typing; with a panel open the keyboard stays away', async () => {
  const input = await open();
  await fireEvent(input, 'focus');
  await fireEvent.press(button('Task list'));
  expect(execCalls.at(-1)).toEqual([{ line: 'task' }, false]);
  await fireEvent.press(button('Format'));
  expect(screen.getByTestId('format-panel')).toBeTruthy(); // stays though the text lost the focus
  await fireEvent.press(button('Bold'));
  expect(execCalls.at(-1)).toEqual([{ wrap: '**' }, true]);
  expect(StyleSheet.flatten(screen.getByTestId('note-head', { includeHiddenElements: true }).props.style)).toMatchObject({
    display: 'none',
  });
  await fireEvent.press(button('Insert'));
  await fireEvent.press(button('Table'));
  expect(execCalls.at(-1)).toEqual([{ block: 'table' }, false]); // typed on from there
  expect(screen.queryByTestId('format-panel')).toBeNull();
});

test('Close brings the keyboard back; tapping into the text closes the panel; hiding the keyboard ends the bar', async () => {
  const input = await open();
  await fireEvent(input, 'focus');
  await fireEvent.press(button('Color'));
  await fireEvent.press(button('Close'));
  expect(screen.queryByTestId('format-panel')).toBeNull();
  expect(bar()).toBeTruthy();
  await fireEvent.press(button('Color'));
  await fireEvent(input, 'focus');
  expect(screen.queryByTestId('format-panel')).toBeNull();
  await fireEvent.press(button('Hide keyboard'));
  expect(bar()).toBeNull();
});

test('Markdown: the panel formats the selected words step by step, and Undo takes the steps back', async () => {
  await open();
  await fireEvent.press(screen.getByRole('radio', { name: 'Markdown' }));
  const input = await screen.findByDisplayValue('# Plan\nthree things');
  await fireEvent(input, 'focus');
  await fireEvent(input, 'selectionChange', { nativeEvent: { selection: { start: 7, end: 12 } } });
  await fireEvent.press(button('Format'));
  const panel = () => screen.getByTestId('format-panel');
  const { within } = require('@testing-library/react-native') as typeof import('@testing-library/react-native');
  await fireEvent.press(within(panel()).getByRole('button', { name: 'Bold' }));
  await fireEvent.press(within(panel()).getByRole('button', { name: 'Underline' }));
  await waitFor(() => expect(screen.getByDisplayValue('# Plan\n**<u>three</u>** things')).toBeTruthy());
  expect(within(panel()).getByRole('button', { name: 'Bold' }).props.accessibilityState).toMatchObject({ selected: true });
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  await waitFor(() => expect(screen.getByDisplayValue('# Plan\n**three** things')).toBeTruthy());
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  await waitFor(() => expect(screen.getByDisplayValue('# Plan\nthree things')).toBeTruthy());
  // Undo brings the selection back too: the next style lands on the same word.
  await fireEvent.press(within(panel()).getByRole('button', { name: 'Italic' }));
  await waitFor(() => expect(screen.getByDisplayValue('# Plan\n*three* things')).toBeTruthy());
});

test('a locked note has no bar', async () => {
  const input = await open({ locked: true });
  await fireEvent(input, 'focus');
  expect(bar()).toBeNull();
});

test('going from a panel back to the keyboard never leaves room for both', async () => {
  const input = await open();
  await fireEvent(input, 'focus');
  await fireEvent.press(button('Format'));
  await fireEvent(screen.getByTestId('format-bar'), 'layout', { nativeEvent: { layout: { height: 334 } } });
  const room = () => StyleSheet.flatten(screen.getByTestId('note-editor').props.style).paddingBottom;
  expect(room()).toBe(334);
  await fireEvent(input, 'focus'); // the bar's own new height is not measured yet
  expect(room()).toBeLessThan(70);
});
