// Every note (the notes folder) read once for links and tags: id, title, text, tags, place.
import { useMemo } from 'react';
import { healthSection } from '../fitness/healthSections';
import { extractTitle, parseNote } from '../model/note';
import type { LinkableNote } from './noteLinks';
import { useNotes } from './useNotes';

export interface IndexedNote extends LinkableNote {
  tags: string[];
  /** Where it lives, for the [[ list (e.g. a Health section's name); '' when nowhere special. */
  place: string;
}

export function useNoteIndex(): IndexedNote[] {
  const notes = useNotes('notes');
  return useMemo(
    () =>
      notes.map((r) => {
        const p = parseNote(r.content);
        const section = typeof p.extra.section === 'string' ? p.extra.section : undefined;
        return {
          localId: r.localId,
          id: p.id,
          title: extractTitle(p.body) || 'Untitled',
          body: p.body,
          tags: p.tags,
          place: healthSection(section)?.label ?? '',
        };
      }),
    [notes],
  );
}
