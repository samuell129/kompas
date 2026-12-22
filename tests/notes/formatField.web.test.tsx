// The web wiring of note formatting: right-click opens the menu where the mouse is, Ctrl+B/I/K and
// Ctrl+Shift+H format, and edits go in as typing when the browser allows it.
import { applyToField, formatKey, listenForFormatting, revealCursor } from '../../src/notes/formatField';

const field = (text: string, start: number, end: number) => {
  const el = document.createElement('textarea');
  el.value = text;
  document.body.appendChild(el);
  el.setSelectionRange(start, end);
  return el;
};

test('formatKey maps the shortcuts', () => {
  const k = (key: string, more: Partial<KeyboardEvent> = {}) =>
    formatKey({ key, ctrlKey: true, metaKey: false, shiftKey: false, altKey: false, ...more });
  expect(k('b')).toEqual({ wrap: '**' });
  expect(k('i')).toEqual({ wrap: '*' });
  expect(k('k')).toBe('webLink');
  expect(k('H', { shiftKey: true })).toEqual({ wrap: '==' });
  expect(k('b', { ctrlKey: false })).toBeNull();
  expect(k('x')).toBeNull();
});

test('right-click opens the menu at the mouse with the selection; Ctrl+B formats and stops there', () => {
  const el = field('one two', 4, 7);
  const onMenu = jest.fn();
  const onFormat = jest.fn();
  const outer = jest.fn();
  window.addEventListener('keydown', outer);
  const stop = listenForFormatting(el, { onMenu, onFormat, enabled: () => true });
  const ctx = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 60 });
  el.dispatchEvent(ctx);
  expect(ctx.defaultPrevented).toBe(true);
  expect(onMenu).toHaveBeenCalledWith({ x: 40, y: 60 }, { start: 4, end: 7 });
  el.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }));
  expect(onFormat).toHaveBeenCalledWith('webLink', { start: 4, end: 7 });
  expect(outer).not.toHaveBeenCalled(); // Ctrl+K here doesn't also open capture
  stop();
  window.removeEventListener('keydown', outer);
});

test('a read-only note keeps the browser menu', () => {
  const el = field('x', 0, 0);
  const onMenu = jest.fn();
  listenForFormatting(el, { onMenu, onFormat: jest.fn(), enabled: () => false });
  const ctx = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
  el.dispatchEvent(ctx);
  expect(ctx.defaultPrevented).toBe(false);
  expect(onMenu).not.toHaveBeenCalled();
});

test('applyToField says false when the browser can’t type it in (the editor then sets the text itself)', () => {
  const el = field('ab', 1, 1);
  expect(applyToField(el, { from: 1, to: 1, insert: '**', sel: { start: 2, end: 2 } })).toBe(false);
});

test('revealCursor brings the cursor’s line into view from below and from above, and leaves a seen one alone', () => {
  const el = field('a\nb\nc', 0, 0);
  Object.defineProperty(el, 'clientHeight', { value: 100 });
  // jsdom lays nothing out: the hidden copy that measures says how far down the cursor's line ends.
  const down = jest.spyOn(HTMLElement.prototype, 'offsetHeight', 'get');
  Object.assign(el.style, { lineHeight: '24px', padding: '0px' });
  el.scrollTop = 0;
  down.mockReturnValue(400);
  revealCursor(el, 5);
  expect(el.scrollTop).toBe(300);
  down.mockReturnValue(350);
  revealCursor(el, 3);
  expect(el.scrollTop).toBe(300);
  down.mockReturnValue(124);
  revealCursor(el, 1);
  expect(el.scrollTop).toBe(100);
  down.mockRestore();
});
