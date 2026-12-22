// What stands beside a note (A3 Gallery, step 7): where it is kept, its checkboxes, when it changed and
// how many notes link to it. A note kept nowhere special has no place, and so no picture.
import { dayKey, parseKey } from '../days/dates';
import { healthSection } from '../fitness/healthSections';
import { parseNote } from '../model/note';
import { folderOf } from '../personal/folders';
import { COLLECTIONS, type SharedSettings } from '../settings/sharedSettings';
import type { IndexedNote } from './noteIndex';
import { linkedFrom } from './noteLinks';

export interface NotePlace {
  name: string;
  href: string;
  /** A home picture… */
  picture?: string;
  /** …or a folder's colour. */
  color?: string;
  private?: boolean;
}

type Folders = Pick<SharedSettings, 'personalFolders' | 'workFolders'>;

export function notePlace(extra: Record<string, unknown>, settings: Folders): NotePlace | null {
  const folder =
    typeof extra.folder === 'string' ? folderOf([...settings.personalFolders, ...settings.workFolders], extra.folder) : undefined;
  if (folder) return { name: folder.name, href: `/folder/${folder.id}`, color: folder.color, private: folder.private };
  const section = extra.collection === 'health' && typeof extra.section === 'string' ? healthSection(extra.section) : undefined;
  if (section) return { name: section.label, href: `/section/${section.id}`, picture: section.picture };
  const collection = COLLECTIONS.find((c) => c.id === extra.collection);
  return collection ? { name: collection.name, href: `/${collection.id}`, picture: collection.picture } : null;
}

/** The text's checkboxes, those in a code block left out. */
export function checkboxes(body: string): { done: number; all: number } {
  let fence = false;
  let done = 0;
  let all = 0;
  for (const line of body.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const box = fence ? null : /^[\s>]*(?:[-*+]|\d+[.)])\s+\[([ xX])\](?:\s|$)/.exec(line);
    if (!box) continue;
    all++;
    if (box[1] !== ' ') done++;
  }
  return { done, all };
}

/** "Edited just now", "today at 14:05", "yesterday", "on 5 Dec"; '' when the note does not say. */
export function editedText(iso: string | null, now: Date): string {
  const at = iso ? new Date(iso) : null;
  if (!at || Number.isNaN(at.getTime())) return '';
  if (now.getTime() - at.getTime() < 60_000) return 'Edited just now';
  const day = dayKey(at);
  const days = Math.round((parseKey(dayKey(now)).getTime() - parseKey(day).getTime()) / 86_400_000);
  if (days <= 0) return `Edited today at ${at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
  if (days === 1) return 'Edited yesterday';
  const year = at.getFullYear() !== now.getFullYear() ? ({ year: 'numeric' } as const) : {};
  return `Edited on ${at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...year })}`;
}

/** `body` is the text as typed now; the header comes from the saved file. */
export function noteFacts(content: string, body: string, index: IndexedNote[], settings: Folders, now: Date): { place: NotePlace | null; lines: string[] } {
  const p = parseNote(content);
  const { done, all } = checkboxes(body);
  const from = linkedFrom(index, p.id).length;
  return {
    place: notePlace(p.extra, settings),
    lines: [
      all ? `${done} of ${all} done` : '',
      editedText(p.updated ?? p.created, now),
      from ? `Linked from ${from} note${from === 1 ? '' : 's'}` : '',
    ].filter(Boolean),
  };
}
