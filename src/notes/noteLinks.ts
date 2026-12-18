// Links between notes (owner's pick A, 17 Dec, docs/mockups/note-links.png). Typed with [[ in the
// editor; saved as a plain Markdown link to the note's id, [Title](note:<id>), so renaming a note never
// breaks a link and other Markdown apps still read it. Pure functions; the editor and preview use them.

const LINK = /\[([^\]\n]*)\]\(note:([0-9A-Za-z]+)\)/g;
const MAX_QUERY = 60;

export const linkText = (title: string, id: string) => `[${title.replace(/[[\]]/g, '')}](note:${id})`;

export function linksIn(body: string): { title: string; id: string }[] {
  return [...body.matchAll(LINK)].map((m) => ({ title: m[1], id: m[2] }));
}

/** An open [[ before the cursor on the same line: where it starts and what was typed after it. */
export function linkQuery(text: string, cursor: number): { start: number; query: string } | null {
  const before = text.slice(0, cursor);
  const start = before.lastIndexOf('[[');
  if (start < 0) return null;
  const query = before.slice(start + 2);
  if (/[\]\n]/.test(query) || query.length > MAX_QUERY) return null;
  return { start, query };
}

/** Replaces [[query (start..cursor) with the link; the cursor goes after it. */
export function insertLink(text: string, start: number, cursor: number, title: string, id: string) {
  const link = linkText(title, id);
  return { text: text.slice(0, start) + link + text.slice(cursor), cursor: start + link.length };
}

/** For preview: each link under its note's current name; a link to a deleted note is struck through. */
export function resolveLinks(body: string, titleOf: (id: string) => string | null): string {
  return body.replace(LINK, (_m, old: string, id: string) => {
    const now = titleOf(id);
    return now === null ? `~~${old}~~` : linkText(now, id);
  });
}

/** For the rich editor: each link under its note's current name; a link to a deleted note stays as written. */
export function retitleLinks(body: string, titleOf: (id: string) => string | null): string {
  return body.replace(LINK, (m, _old: string, id: string) => {
    const now = titleOf(id);
    return now === null ? m : linkText(now, id);
  });
}

export interface LinkableNote {
  localId: string;
  id: string | null;
  title: string;
  body: string;
}

/** The notes that link to `id`, each with the line around its first link (links read as the notes' current names). */
export function linkedFrom(notes: LinkableNote[], id: string | null): { localId: string; title: string; snippet: string }[] {
  if (!id) return [];
  const titles = new Map(notes.filter((n) => n.id).map((n) => [n.id as string, n.title]));
  const out: { localId: string; title: string; snippet: string }[] = [];
  for (const n of notes) {
    if (n.id === id) continue;
    const line = n.body.split(/\r?\n/).find((l) => linksIn(l).some((x) => x.id === id));
    if (!line) continue;
    const snippet = line
      .replace(LINK, (_m, title: string, to: string) => titles.get(to) ?? title)
      .replace(/^(#+|[-*+]|\d+\.|>)\s+/, '')
      .trim();
    out.push({ localId: n.localId, title: n.title, snippet: snippet.length > 120 ? `${snippet.slice(0, 119)}…` : snippet });
  }
  return out;
}
