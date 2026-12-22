// The phone's format bar (owner's pick A, 22 Dec, docs/mockups/note-format-phone.png): above the keyboard while
// a note is typed in; Aa and the palette open a panel in the keyboard's place, + a list of things to insert.
import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { FormatBar, type BarPanel, type BarState } from '../../src/notes/FormatBar';
import { keyboardInset } from '../../src/ui/keyboardInset';

const onPick = jest.fn();
const onHide = jest.fn();
beforeEach(() => jest.clearAllMocks());

const STATE: BarState = { lineStyle: 'body', marks: [], colors: { text: null, highlight: null }, empty: false };
function Bar({ start = null, ...state }: Partial<BarState> & { start?: BarPanel | null }) {
  const [panel, setPanel] = useState<BarPanel | null>(start);
  return <FormatBar state={{ ...STATE, ...state }} panel={panel} onPanel={setPanel} onPick={onPick} onHide={onHide} bottom={0} />;
}
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

test('one tap makes a checklist or bullets, undoes, or hides the keyboard', async () => {
  await render(<Bar />);
  await press('Task list');
  expect(onPick).toHaveBeenLastCalledWith({ line: 'task' });
  await press('Bullet list');
  expect(onPick).toHaveBeenLastCalledWith({ line: 'bullet' });
  await press('Undo');
  expect(onPick).toHaveBeenLastCalledWith('undo');
  await press('Hide keyboard');
  expect(onHide).toHaveBeenCalled();
});

test('a list button that is on turns the line back to body text', async () => {
  await render(<Bar lineStyle="bullet" />);
  expect(screen.getByRole('button', { name: 'Bullet list' }).props.accessibilityState).toMatchObject({ selected: true });
  await press('Bullet list');
  expect(onPick).toHaveBeenLastCalledWith({ line: 'body' });
});

test('Aa opens Format: headings, every text style with the ones in use lit, lists and quote; it stays open', async () => {
  await render(<Bar marks={['**']} />);
  await press('Format');
  await press('Heading 2');
  expect(onPick).toHaveBeenLastCalledWith({ line: 'h2' });
  expect(screen.getByRole('button', { name: 'Bold' }).props.accessibilityState).toMatchObject({ selected: true });
  await press('Underline');
  expect(onPick).toHaveBeenLastCalledWith({ wrap: '<u>' });
  for (const name of ['Italic', 'Strikethrough', 'Code', 'Numbered list', 'Quote', 'Clear formatting'])
    expect(screen.getByRole('button', { name })).toBeTruthy();
  await press('Close');
  expect(screen.queryByRole('button', { name: 'Heading 2' })).toBeNull();
});

test('a list item can be moved in and out; other lines cannot', async () => {
  const view = await render(<Bar start="format" />);
  await press('Move in');
  expect(onPick).not.toHaveBeenCalled();
  await view.unmount();
  await render(<Bar start="format" lineStyle="number" />);
  await press('Move in');
  expect(onPick).toHaveBeenLastCalledWith('indent');
  await press('Move out');
  expect(onPick).toHaveBeenLastCalledWith('outdent');
});

test('colors for the selected words; with no words selected it says so', async () => {
  const view = await render(<Bar start="color" colors={{ text: 'Red', highlight: null }} />);
  expect(screen.getByRole('button', { name: 'Text color Red' }).props.accessibilityState).toMatchObject({ selected: true });
  await press('Highlight Green');
  expect(onPick).toHaveBeenLastCalledWith({ color: 'Green', kind: 'highlight' });
  await view.unmount();
  onPick.mockClear();
  await render(<Bar start="color" empty />);
  expect(screen.getByText('Select words first')).toBeTruthy();
  await press('Highlight Green');
  expect(onPick).not.toHaveBeenCalled();
});

test('+ lists everything the PC menu inserts', async () => {
  await render(<Bar start="insert" />);
  await press('Link to a note');
  expect(onPick).toHaveBeenLastCalledWith('noteLink');
  await press('Table');
  expect(onPick).toHaveBeenLastCalledWith({ block: 'table' });
  for (const name of ['Web link', 'Callout', 'Divider', 'Code block', 'Today’s date'])
    expect(screen.getByRole('button', { name })).toBeTruthy();
});

test('how much of the page the keyboard covers', () => {
  expect(keyboardInset({ page: 812, height: 440, offsetTop: 0, scale: 1 })).toBe(372);
  expect(keyboardInset({ page: 812, height: 440, offsetTop: 100, scale: 1 })).toBe(272); // iOS moved the page up
  expect(keyboardInset({ page: 812, height: 812, offsetTop: 0, scale: 1 })).toBe(0);
  expect(keyboardInset({ page: 812, height: 760, offsetTop: 0, scale: 1 })).toBe(0); // the browser's own bar, not a keyboard
  expect(keyboardInset({ page: 812, height: 406, offsetTop: 0, scale: 2 })).toBe(0); // zoomed in, no keyboard
});
