// In-memory index of every live file's frontmatter (spec 5.2). Screens ask questions across many
// files ("habit ticks this month"); they read this instead of parsing the store each time.
// A file is parsed again only when its text changed.
import type { Store } from '../store/types';
import type { FileRecord } from '../model/types';
import { splitFrontmatter } from '../model/note';
import { isWallPath } from '../model/paths';

export interface IndexEntry {
  localId: string;
  path: string;
  folder: string; // the path up to the last '/', '' for a file at the root
  type: string;
  fields: Record<string, unknown>; // the whole frontmatter as written, id/type/created/updated/tags included
  body: string;
}

export type FileIndex = ReturnType<typeof createFileIndex>;

function toEntry(r: FileRecord): IndexEntry {
  const split = splitFrontmatter(r.content);
  const fields = split?.fields ?? {};
  const slash = r.path.lastIndexOf('/');
  return {
    localId: r.localId,
    path: r.path,
    folder: slash >= 0 ? r.path.slice(0, slash) : '',
    type: typeof fields.type === 'string' && fields.type ? fields.type : 'note',
    fields,
    body: split ? split.body : r.content,
  };
}

export function createFileIndex(store: Store) {
  // localId -> the record text it was parsed from, and the entry.
  let cache = new Map<string, { content: string; path: string; entry: IndexEntry }>();
  let entries: IndexEntry[] = [];
  let version = 0;
  const listeners = new Set<() => void>();

  async function load(): Promise<boolean> {
    const next = new Map<string, { content: string; path: string; entry: IndexEntry }>();
    let changed = false;
    for (const r of await store.getAll()) {
      if (r.deleted || isWallPath(r.path)) continue; // wallpaper pictures are not notes
      const old = cache.get(r.localId);
      if (old && old.content === r.content && old.path === r.path) {
        next.set(r.localId, old);
      } else {
        next.set(r.localId, { content: r.content, path: r.path, entry: toEntry(r) });
        changed = true;
      }
    }
    if (next.size !== cache.size) changed = true;
    cache = next;
    if (changed) {
      entries = [...next.values()].map((x) => x.entry);
      version++;
    }
    return changed;
  }

  // Store events can arrive faster than a load finishes: loads run one after another.
  // A failed load is logged and skipped, so the next store event still updates the index.
  let queue: Promise<void> = Promise.resolve();
  const reload = () => {
    queue = queue.then(async () => {
      try {
        if (await load()) [...listeners].forEach((l) => l());
      } catch (e) {
        console.warn('File index: load failed, will retry on the next change', e);
      }
    });
    return queue;
  };

  // Screens may subscribe while the first load runs: tell them when it lands.
  const first = load().then(
    (changed) => {
      if (changed) [...listeners].forEach((l) => l());
    },
    (e) => console.warn('File index: first load failed, will retry on the next change', e),
  );
  store.subscribe(() => {
    void first.then(reload);
  });

  return {
    ready: (): Promise<void> => first,
    all: (): IndexEntry[] => entries,
    inFolder: (folder: string): IndexEntry[] => {
      const key = folder.toLowerCase();
      return entries.filter((e) => e.folder.toLowerCase() === key);
    },
    byPath: (path: string): IndexEntry | undefined => {
      const key = path.toLowerCase();
      return entries.find((e) => e.path.toLowerCase() === key);
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    version: (): number => version,
  };
}
