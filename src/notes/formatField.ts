// The web side of note formatting: right-click on the note's text opens Kompas's menu (not the
// browser's), Ctrl+B / Ctrl+I / Ctrl+K / Ctrl+Shift+H format, and an edit goes into the text field as
// typing, so the browser's own Ctrl+Z undoes it.
import type { FormatCmd } from './FormatMenu';
import type { Edit, Sel } from './mdFormat';

type KeyLike = { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean };

export function formatKey(e: KeyLike): FormatCmd | null {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null;
  const k = e.key.toLowerCase();
  if (e.shiftKey) return k === 'h' ? { wrap: '==' } : null;
  if (k === 'b') return { wrap: '**' };
  if (k === 'i') return { wrap: '*' };
  if (k === 'u') return { wrap: '<u>' };
  if (k === 'k') return 'webLink'; // in a note's text; Ctrl+K elsewhere opens search
  return null;
}

const selOf = (el: HTMLTextAreaElement): Sel => ({ start: el.selectionStart, end: el.selectionEnd });

/** Listens on the note's text field; returns the function that stops listening. */
export function listenForFormatting(
  el: HTMLTextAreaElement,
  on: { onMenu: (at: { x: number; y: number }, sel: Sel) => void; onFormat: (cmd: FormatCmd, sel: Sel) => void; enabled: () => boolean },
): () => void {
  const menu = (e: MouseEvent) => {
    if (!on.enabled()) return;
    e.preventDefault();
    on.onMenu({ x: e.clientX, y: e.clientY }, selOf(el));
  };
  const key = (e: KeyboardEvent) => {
    if (!on.enabled()) return;
    const cmd = formatKey(e);
    if (!cmd) return;
    e.preventDefault();
    e.stopPropagation(); // the app's own shortcuts listen on window
    on.onFormat(cmd, selOf(el));
  };
  el.addEventListener('contextmenu', menu);
  el.addEventListener('keydown', key);
  el.dataset.formatKeys = '1'; // the app-wide Ctrl+K (search) leaves this field's Ctrl+K to it (ownsCtrlK)
  return () => {
    el.removeEventListener('contextmenu', menu);
    el.removeEventListener('keydown', key);
    delete el.dataset.formatKeys;
  };
}

/** Scrolls a text field so its cursor is seen (the keyboard has just taken part of it): a hidden copy tells how far down it is. */
export function revealCursor(el: HTMLTextAreaElement, at: number): void {
  const css = getComputedStyle(el);
  const copy = document.createElement('div');
  for (const k of ['font', 'letterSpacing', 'padding', 'lineHeight'] as const) copy.style[k] = css[k];
  Object.assign(copy.style, {
    position: 'absolute',
    visibility: 'hidden',
    boxSizing: 'border-box',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
    width: `${el.clientWidth}px`,
  });
  copy.textContent = el.value.slice(0, at) + '\u200b';
  document.body.appendChild(copy);
  const down = copy.offsetHeight; // the cursor's line, with the padding under it
  copy.remove();
  const line = down - (parseFloat(css.lineHeight) || 24) - (parseFloat(css.paddingBottom) || 0); // its top
  if (down > el.scrollTop + el.clientHeight) el.scrollTop = down - el.clientHeight;
  else if (line < el.scrollTop) el.scrollTop = Math.max(0, line);
}

/** Types the edit into the field (undoable); false when the browser won't, so the caller sets the text. */
export function applyToField(el: HTMLTextAreaElement, e: Edit): boolean {
  if (typeof document.execCommand !== 'function') return false;
  el.focus();
  el.setSelectionRange(e.from, e.to);
  let ok: boolean;
  try {
    ok = e.insert ? document.execCommand('insertText', false, e.insert) : e.from === e.to || document.execCommand('delete');
  } catch {
    ok = false;
  }
  if (!ok) return false;
  el.setSelectionRange(e.sel.start, e.sel.end);
  return true;
}
