// Tags on notes (owner's pick A, 17 Dec, docs/mockups/note-tags.png): a row under the title, saved in
// the note's header as tags: [...]. Small letters, spaces become dashes, accents kept. Pure functions.
import { fold } from './noteSearch';

export function cleanTag(s: string): string {
  return s.trim().replace(/^#+/, '').replace(/,/g, '').trim().toLocaleLowerCase().replace(/\s+/g, '-');
}

/** Clean, unique, in the order given. */
export const cleanTags = (tags: string[]) => [...new Set(tags.map(cleanTag).filter(Boolean))];

export function tagCounts(lists: string[][]): { tag: string; n: number }[] {
  const n = new Map<string, number>();
  for (const l of lists) for (const t of new Set(l)) n.set(t, (n.get(t) ?? 0) + 1);
  return [...n].map(([tag, c]) => ({ tag, n: c })).sort((a, b) => b.n - a.n || a.tag.localeCompare(b.tag));
}

/** Tags already in use for the + Tag field: starting with the typed letters first, then containing them. */
export function suggestTags(all: { tag: string; n: number }[], typed: string, have: string[], max = 6): string[] {
  const q = fold(cleanTag(typed));
  const free = all.filter((x) => !have.includes(x.tag)).map((x) => x.tag);
  if (!q) return free.slice(0, max);
  const starts = free.filter((t) => fold(t).startsWith(q));
  const contains = free.filter((t) => !fold(t).startsWith(q) && fold(t).includes(q));
  return [...starts, ...contains].slice(0, max);
}

/** A search: #words are tags, the rest is text. */
export function searchParts(query: string): { tags: string[]; text: string } {
  const tags: string[] = [];
  const text: string[] = [];
  for (const w of query.trim().split(/\s+/).filter(Boolean)) {
    if (w.startsWith('#')) {
      const t = cleanTag(w);
      if (t) tags.push(t);
    } else text.push(w);
  }
  return { tags, text: text.join(' ') };
}
