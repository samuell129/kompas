// Pictures on the internet in a note (pasted from a web page) wait for a tap: loading one tells its
// server that the note was opened, and from where, also for a private note. One tap shows all of the
// note's pictures, until the note is opened again.
import type { Node } from 'prosemirror-model';
import type { NodeView } from 'prosemirror-view';

/** Read the way the browser reads an address: spaces and line breaks dropped, \ as /. */
const addressOf = (src: string) =>
  src
    .replace(/[\t\r\n]/g, '')
    .trim()
    .replace(/\\/g, '/');
export const isRemoteImage = (src: string): boolean => /^(https?:|\/\/)/i.test(addressOf(src));

function siteOf(src: string): string {
  try {
    return new URL(addressOf(src), 'https://x.invalid').hostname.replace(/^www\./, '');
  } catch {
    return 'the internet';
  }
}

/** Draws the pictures of one open note. */
export function createImageView() {
  let shown = false;
  const waiting = new Set<() => void>();
  return (node: Node): NodeView & { dom: HTMLElement } => {
    const { src, alt, title } = node.attrs as { src: string; alt: string | null; title: string | null };
    const dom = document.createElement('span');
    const show = () => {
      const img = document.createElement('img');
      img.referrerPolicy = 'no-referrer';
      if (alt) img.alt = alt;
      if (title) img.title = title;
      img.setAttribute('src', src);
      dom.replaceChildren(img);
    };
    if (shown || !isRemoteImage(src)) show();
    else {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = `Show picture from ${siteOf(src)}`;
      button.title = [alt, 'Loading it tells that site you opened this note.'].filter(Boolean).join('. ');
      button.style.cssText =
        'font:inherit;font-size:0.9em;color:inherit;background:transparent;border:1px dashed currentColor;border-radius:10px;padding:8px 12px;min-height:44px;max-width:100%;overflow-wrap:anywhere;cursor:pointer;opacity:0.8';
      button.addEventListener('click', () => {
        shown = true;
        for (const f of waiting) f();
        waiting.clear();
      });
      waiting.add(show);
      dom.append(button);
    }
    return {
      dom,
      stopEvent: (e) => (e.target as HTMLElement).closest?.('button') !== null && !e.type.startsWith('drag'),
      ignoreMutation: () => true,
      destroy: () => void waiting.delete(show),
    };
  };
}
