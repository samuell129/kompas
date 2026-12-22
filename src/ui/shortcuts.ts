// Keyboard shortcuts for the PC web app (Apple: respect standard shortcuts, keep custom ones few), the
// browser tab's title per page, and the registry that lets Ctrl/⌘+Z undo the delete an Undo toast offers.
// The key handler itself is useGlobalShortcuts (src/ui/useGlobalShortcuts.ts); this file stays pure.

import { healthSection } from '../fitness/healthSections';
import { SCREEN_TITLES, SIDEBAR_TABS } from './sidebarRules';

export type Shortcut = 'settings' | 'search' | 'capture' | 'newTask' | 'undo' | 'previous' | 'next' | 'sidebar' | 'shortcuts';

export interface KeyLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  code?: string;
}

/** The list Settings shows; the keys read as on Windows, with ⌘ for Ctrl on a Mac. */
export const SHORTCUT_LIST: { keys: string; does: string }[] = [
  { keys: 'N', does: 'New task' },
  { keys: 'Ctrl+K', does: 'Search everything' },
  { keys: '/', does: 'Capture a thought' },
  { keys: 'Ctrl+,', does: 'Settings' },
  { keys: 'Ctrl+Z', does: 'Undo the last delete' },
  { keys: '← →', does: 'Previous or next month in Calendar' },
  { keys: 'Ctrl+\\', does: 'Show or hide the sidebar' },
  { keys: 'Esc', does: 'Close a dialog' },
  { keys: '?', does: 'This list of shortcuts' },
];

// For a key press whose `key` is empty (some layouts and remote keyboards): its character by position.
const FROM_CODE: Record<string, string> = { Comma: ',', KeyK: 'k', KeyZ: 'z', KeyN: 'n', Backslash: '\\', Slash: '/' };

/** Which shortcut a key press is. `typing`: focus is in a text field, where plain keys are text. */
export function shortcutFor(e: KeyLike, typing: boolean): Shortcut | null {
  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key || FROM_CODE[e.code ?? ''] || '';
  if (mod && !e.altKey) {
    if (k === ',') return 'settings';
    if (k === 'k') return 'search'; // Phase 3; in a note's text Ctrl+K still inserts a link (the editor claims it first)
    if (k === '\\') return 'sidebar';
    // In a text field Ctrl+Z is the field's own undo.
    if (k === 'z' && !e.shiftKey && !typing) return 'undo';
    return null;
  }
  // ? needs Shift on most keyboards, so it is checked before plain keys refuse Shift.
  if (k === '?' && !typing && !e.altKey) return 'shortcuts';
  if (typing || e.altKey || e.shiftKey) return null;
  if (k === 'n') return 'newTask';
  if (k === '/') return 'capture';
  if (k === 'ArrowLeft') return 'previous';
  if (k === 'ArrowRight') return 'next';
  return null;
}

/** A note's text keeps Ctrl+K for "insert a link": the rich editor, or the Markdown field (marked by formatField). */
export function ownsCtrlK(el: { isContentEditable?: boolean; dataset?: { formatKeys?: string } } | null): boolean {
  return !!el && (!!el.isContentEditable || !!el.dataset?.formatKeys);
}

// --- Undo: the newest Undo toast or removed-row registers its undo while it shows.
const undos: (() => void)[] = [];

export function registerUndo(fn: () => void): () => void {
  undos.push(fn);
  return () => {
    const i = undos.lastIndexOf(fn);
    if (i >= 0) undos.splice(i, 1);
  };
}

/** Runs the newest registered undo; false when nothing can be undone. */
export function runUndo(): boolean {
  const fn = undos[undos.length - 1];
  if (!fn) return false;
  fn();
  return true;
}

// --- Bus: screens listen for the shortcuts that act on them (capture box, calendar arrows).
const listeners = new Map<Shortcut, Set<() => void>>();

export function onShortcut(name: Shortcut, fn: () => void): () => void {
  const set = listeners.get(name) ?? new Set();
  set.add(fn);
  listeners.set(name, set);
  return () => {
    set.delete(fn);
  };
}

/** Tells the listeners; false when no screen is listening. */
export function emitShortcut(name: Shortcut): boolean {
  const set = listeners.get(name);
  if (!set || set.size === 0) return false;
  set.forEach((fn) => fn());
  return true;
}

// --- Browser tab title (Apple: a useful title per window, not the app name alone).
const TITLES: Record<string, string> = Object.fromEntries([
  ...SIDEBAR_TABS.map((x) => [x.name === 'index' ? '' : x.name, x.title]),
  ...Object.entries(SCREEN_TITLES).map(([screen, title]) => [screen.split('/')[0], title]),
]);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function pageTitle(pathname: string): string {
  const [first = '', second] = pathname.replace(/^\/+/, '').split('/');
  if (first === 'day' && second && /^\d{4}-\d{2}-\d{2}$/.test(second)) {
    return `${Number(second.slice(8))} ${MONTHS[Number(second.slice(5, 7)) - 1]} · Kompas`;
  }
  // A Health & Fitness section carries its own name. A folder stays "Folder": its name can be a private one.
  const name =
    first === 'section'
      ? (healthSection(second)?.label ?? TITLES.section)
      : first === 'event' && second === 'new'
        ? 'New event'
        : TITLES[first];
  return name ? `${name} · Kompas` : 'Kompas';
}
