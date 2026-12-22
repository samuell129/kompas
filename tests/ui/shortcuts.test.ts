import { emitShortcut, pageTitle, registerUndo, runUndo, shortcutFor, onShortcut, ownsCtrlK } from '../../src/ui/shortcuts';

const key = (k: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }> = {}) => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...mods,
});

describe('shortcutFor', () => {
  test('Ctrl or Cmd with comma opens settings', () => {
    expect(shortcutFor(key(',', { ctrlKey: true }), false)).toBe('settings');
    expect(shortcutFor(key(',', { metaKey: true }), true)).toBe('settings');
  });

  test('falls back to the physical key when the layout gives no character', () => {
    expect(shortcutFor({ ...key('', { ctrlKey: true }), code: 'Comma' }, false)).toBe('settings');
    expect(shortcutFor({ ...key('', { ctrlKey: true }), code: 'Backslash' }, false)).toBe('sidebar');
  });

  test('Ctrl+K opens search (also from a text field); / goes to the capture box, only when not typing', () => {
    expect(shortcutFor(key('k', { ctrlKey: true }), true)).toBe('search');
    expect(shortcutFor(key('k', { metaKey: true }), false)).toBe('search');
    expect(shortcutFor(key('/'), false)).toBe('capture');
    expect(shortcutFor(key('/'), true)).toBeNull();
  });

  test('N makes a new task when not typing', () => {
    expect(shortcutFor(key('n'), false)).toBe('newTask');
    expect(shortcutFor(key('n'), true)).toBeNull();
    expect(shortcutFor(key('n', { ctrlKey: true }), false)).toBeNull();
  });

  test('Ctrl+Z undoes only outside text fields, so typing keeps its own undo', () => {
    expect(shortcutFor(key('z', { ctrlKey: true }), false)).toBe('undo');
    expect(shortcutFor(key('z', { ctrlKey: true }), true)).toBeNull();
    expect(shortcutFor(key('z', { ctrlKey: true, shiftKey: true }), false)).toBeNull();
  });

  test('arrows step the calendar, Ctrl+backslash toggles the sidebar', () => {
    expect(shortcutFor(key('ArrowLeft'), false)).toBe('previous');
    expect(shortcutFor(key('ArrowRight'), false)).toBe('next');
    expect(shortcutFor(key('ArrowLeft'), true)).toBeNull();
    expect(shortcutFor(key('\\', { ctrlKey: true }), false)).toBe('sidebar');
  });
});

describe('undo registry', () => {
  test('runs the newest undo and forgets it once unregistered', () => {
    const first = jest.fn();
    const second = jest.fn();
    const offFirst = registerUndo(first);
    const offSecond = registerUndo(second);
    expect(runUndo()).toBe(true);
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
    offSecond();
    offFirst();
    expect(runUndo()).toBe(false);
  });
});

describe('shortcut bus', () => {
  test('delivers to listeners until they stop listening', () => {
    const fn = jest.fn();
    const off = onShortcut('next', fn);
    emitShortcut('next');
    off();
    emitShortcut('next');
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('pageTitle', () => {
  test('names the page, then the app', () => {
    expect(pageTitle('/')).toBe('Home · Kompas');
    expect(pageTitle('/calendar')).toBe('Calendar · Kompas');
    expect(pageTitle('/tasks')).toBe('Tasks · Kompas');
    expect(pageTitle('/task/abc')).toBe('Task · Kompas');
    expect(pageTitle('/day/2026-12-14')).toBe('14 Dec · Kompas');
    for (const [path, name] of [
      ['money', 'Money'],
      ['food', 'Food'],
      ['books', 'Books'],
      ['travel', 'Travel'],
      ['tools', 'Tools'],
      ['interesting', 'Interesting'],
      ['entertainment', 'Entertainment'],
      ['bible', 'Bible verses'],
      ['worship', 'Worship'],
      ['sbor', 'Church'],
      ['zamysleni', 'Reflections'],
      ['health', 'Health & Fitness'],
      ['routines', 'Routines'],
      ['folder/growth', 'Folder'],
      ['event/new', 'New event'],
      ['event/a/b', 'Event'],
    ])
      expect(pageTitle(`/${path}`)).toBe(`${name} · Kompas`);
    expect(pageTitle('/section/supplements')).toBe('Supplements · Kompas'); // the section's own name
    expect(pageTitle('/unknown-thing')).toBe('Kompas');
  });
});

test('? opens the keyboard shortcuts sheet (it needs Shift on most keyboards), but not while typing', () => {
  expect(shortcutFor(key('?', { shiftKey: true }), false)).toBe('shortcuts');
  expect(shortcutFor(key('?'), false)).toBe('shortcuts');
  expect(shortcutFor(key('?', { shiftKey: true }), true)).toBeNull();
  expect(shortcutFor(key('?', { ctrlKey: true }), false)).toBeNull();
});

test("Ctrl+K stays a note's own (insert a link) in its text, and is search everywhere else", () => {
  expect(ownsCtrlK({ isContentEditable: true })).toBe(true); // the rich editor
  expect(ownsCtrlK({ isContentEditable: false, dataset: { formatKeys: '1' } })).toBe(true); // the Markdown field
  expect(ownsCtrlK({ isContentEditable: false, dataset: {} })).toBe(false); // the capture box, any other field
  expect(ownsCtrlK(null)).toBe(false);
});
