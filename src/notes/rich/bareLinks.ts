// A bare web address becomes a link while it is typed or pasted, by the same rules as when the note is read
// from its Markdown (markdownDoc.ts), so the note looks the same before and after it is opened again.
import type { Mark, Node as PMNode } from 'prosemirror-model';
import { Plugin, PluginKey, type EditorState, type Transaction } from 'prosemirror-state';
import { webAddressesIn } from './markdownDoc';
import { richSchema as s } from './schema';

const key = new PluginKey('bareLinks');

/** Looks again at the paragraph with the cursor (after the keyboard has finished composing a word). */
export const relink = (state: EditorState): Transaction => state.tr.setMeta(key, true);

const linkOf = (n: PMNode) => n.marks.find((m) => m.type === s.marks.link);
const isPlain = (n: PMNode) => n.isText && !s.marks.code.isInSet(n.marks) && (linkOf(n)?.attrs.bare ?? true);

/** Makes the links in one paragraph match its text. Named links, note links and code are left alone. */
function fix(tr: Transaction, block: PMNode, start: number) {
  let run: { text: string; from: number; marks: readonly Mark[]; links: { from: number; to: number; href: string }[] } | null = null;
  const close = () => {
    if (!run) return;
    const { from, links, text } = run;
    run = null;
    const want = webAddressesIn(text).map((a) => ({ from: from + a.from, to: from + a.to, href: a.href }));
    if (JSON.stringify(want) === JSON.stringify(links)) return;
    if (links.length) tr.removeMark(from, from + text.length, s.marks.link);
    for (const w of want) tr.addMark(w.from, w.to, s.marks.link.create({ href: w.href, bare: true }));
  };
  block.forEach((n, offset) => {
    if (!isPlain(n)) return close();
    const from = start + offset;
    const marks = s.marks.link.removeFromSet(n.marks);
    // Bold or colour in the middle ends an address, as it does in the Markdown.
    if (run && !sameMarks(run.marks, marks)) close();
    run ??= { text: '', from, marks, links: [] };
    run.text += n.text;
    const link = linkOf(n);
    if (link) run.links.push({ from, to: from + n.nodeSize, href: link.attrs.href });
  });
  close();
}

const sameMarks = (a: readonly Mark[], b: readonly Mark[]) => a.length === b.length && a.every((m, i) => m.eq(b[i]));

export function bareLinks() {
  return new Plugin({
    key,
    appendTransaction(trs, before, state) {
      const asked = trs.some((t) => t.getMeta(key));
      if (!asked && !trs.some((t) => t.docChanged)) return null;
      // Changing the text under a keyboard that is composing a word would break the word.
      if (trs.some((t) => t.getMeta('composition') !== undefined)) return null;
      const old = new Set<PMNode>();
      before.doc.descendants((n) => void (n.isTextblock && old.add(n)));
      if (asked) old.delete(state.selection.$from.parent);
      const tr = state.tr;
      state.doc.descendants((n, pos) => {
        if (n.isTextblock && !n.type.spec.code && !old.has(n)) fix(tr, n, pos + 1);
        return !n.isTextblock;
      });
      return tr.docChanged ? tr.setStoredMarks(state.storedMarks) : null;
    },
  });
}
