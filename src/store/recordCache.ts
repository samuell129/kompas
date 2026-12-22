// Every record kept in memory, so asking for all files doesn't read the whole database again. The database
// is always written first; what was written (or what another window wrote) is then changed here too.
import type { FileRecord } from '../model/types';

export type RecordCache = ReturnType<typeof createRecordCache>;

export function createRecordCache(readAll: () => Promise<FileRecord[]>) {
  let kept: Map<string, FileRecord> | null = null;
  let loading: Promise<Map<string, FileRecord>> | null = null;
  // Changes made while the first read runs: it may have started before them, so they are put on top.
  let late: [string, FileRecord | null][] = [];

  const apply = (to: Map<string, FileRecord>, id: string, r: FileRecord | null) => {
    if (r) to.set(id, r);
    else to.delete(id);
  };

  function load() {
    late = [];
    loading = readAll()
      .then((all) => {
        const map = new Map(all.map((r) => [r.localId, r]));
        for (const [id, r] of late) apply(map, id, r);
        kept = map;
        return map;
      })
      .finally(() => {
        loading = null;
        late = [];
      });
    return loading;
  }

  return {
    /** Copies, so a caller that changes one does not change what is kept. */
    all: async (): Promise<FileRecord[]> => [...(kept ?? (await (loading ?? load()))).values()].map((r) => ({ ...r })),
    /** After a write reached the database: the record as written, or null when it is gone. */
    changed(id: string, r: FileRecord | null) {
      const copy = r && { ...r };
      if (loading) late.push([id, copy]);
      else if (kept) apply(kept, id, copy);
    },
    /** The database may hold something newer: read it again when next asked. */
    forget() {
      kept = null;
    },
  };
}
