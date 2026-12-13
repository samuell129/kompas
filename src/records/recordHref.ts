// Where a record opens: notes and ideas in the note editor, tasks, projects and goals on their screens.
import type { Href } from 'expo-router';
import type { IndexEntry } from '../data/fileIndex';

export function recordHref(e: IndexEntry): Href {
  if (e.folder === 'tasks') return `/task/${e.fields.id}` as Href;
  if (e.folder === 'projects') return `/project/${e.fields.id}` as Href;
  if (e.folder === 'goals') return `/goal/${e.fields.id}` as Href;
  return `/note/${e.localId}` as Href;
}
