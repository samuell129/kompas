// The note's right-click menu (layout A, 17 Dec): Cut/Copy/Paste, Format/Paragraph/Insert submenus,
// links, Select all; and the commands it runs.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { apply } from '../../src/notes/mdFormat';
import { COLORS } from '../../src/notes/noteColors';
import { FormatMenu, runCommand } from '../../src/notes/FormatMenu';

const item = (name: string) => screen.getByRole('menuitem', { name });

test('the top level lists the clipboard, three submenus, links and Select all', async () => {
  await render(<FormatMenu at={{ x: 10, y: 10 }} lineStyle="body" onPick={jest.fn()} onClose={jest.fn()} />);
  const names = screen.getAllByRole('menuitem').map((x) => x.props.accessibilityLabel);
  expect(names).toEqual(['Cut', 'Copy', 'Paste', 'Format', 'Color', 'Paragraph', 'Insert', 'Link to a note…', 'Web link…', 'Select all']);
});

test('Format opens its submenu; Bold picks the bold command and closes', async () => {
  const onPick = jest.fn();
  const onClose = jest.fn();
  await render(<FormatMenu at={{ x: 10, y: 10 }} lineStyle="body" onPick={onPick} onClose={onClose} />);
  await fireEvent.press(item('Format'));
  for (const n of ['Bold', 'Italic', 'Strikethrough', 'Highlight', 'Code', 'Clear formatting']) expect(item(n)).toBeTruthy();
  await fireEvent.press(item('Bold'));
  expect(onPick).toHaveBeenCalledWith({ wrap: '**' });
  expect(onClose).toHaveBeenCalled();
});

test("Paragraph ticks the line's current style", async () => {
  await render(<FormatMenu at={{ x: 10, y: 10 }} lineStyle="h2" onPick={jest.fn()} onClose={jest.fn()} />);
  await fireEvent.press(item('Paragraph'));
  expect(item('Heading 2').props.accessibilityState).toMatchObject({ checked: true });
  expect(item('Body').props.accessibilityState).toMatchObject({ checked: false });
  for (const n of ['Heading 1', 'Heading 3', 'Bullet list', 'Numbered list', 'Task list', 'Quote']) expect(item(n)).toBeTruthy();
});

test('Insert lists table, callout, divider, code block and the date', async () => {
  const onPick = jest.fn();
  await render(<FormatMenu at={{ x: 10, y: 10 }} lineStyle="body" onPick={onPick} onClose={jest.fn()} />);
  await fireEvent.press(item('Insert'));
  for (const n of ['Table', 'Callout', 'Divider', 'Code block']) expect(item(n)).toBeTruthy();
  await fireEvent.press(item('Today’s date'));
  expect(onPick).toHaveBeenCalledWith({ block: 'date' });
});

test('runCommand: Link to a note starts [[ with the selection as the search', () => {
  const e = runCommand('see Week', { start: 4, end: 8 }, 'noteLink')!;
  expect(apply('see Week', e)).toBe('see [[Week');
  expect(e.sel).toEqual({ start: 10, end: 10 });
  expect(apply('a b', runCommand('a b', { start: 2, end: 3 }, { wrap: '==' })!)).toBe('a ==b==');
  expect(runCommand('a', { start: 0, end: 0 }, 'copy')).toBeNull();
});

test('Color shows Text and Highlight side by side, ticks the current ones, and picks a colour', async () => {
  const onPick = jest.fn();
  await render(
    <FormatMenu at={{ x: 10, y: 10 }} lineStyle="body" colors={{ text: 'Red', highlight: null }} onPick={onPick} onClose={jest.fn()} />,
  );
  await fireEvent.press(item('Color'));
  for (const c of COLORS) {
    expect(item(`Text color ${c.name}`)).toBeTruthy();
    expect(item(`Highlight ${c.name}`)).toBeTruthy();
  }
  expect(item('Text color Red').props.accessibilityState).toMatchObject({ checked: true });
  expect(item('No highlight').props.accessibilityState).toMatchObject({ checked: true });
  await fireEvent.press(item('Highlight Blue'));
  expect(onPick).toHaveBeenCalledWith({ color: 'Blue', kind: 'highlight' });
  expect(apply('a b', runCommand('a b', { start: 2, end: 3 }, { color: 'Green', kind: 'text' })!)).toBe(
    'a <span style="color:#4CD07D">b</span>',
  );
});

test('a click on Format keeps the submenu that hovering has already opened, with Underline in it', async () => {
  await render(<FormatMenu at={{ x: 10, y: 10 }} lineStyle="body" onPick={jest.fn()} onClose={jest.fn()} />);
  await fireEvent.press(item('Format')); // open, as the pointer arriving leaves it
  await fireEvent.press(item('Format'));
  expect(item('Underline')).toBeTruthy();
});
