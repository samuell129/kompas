import type { FileRecord } from '../model/types';
import type { RemoteItem } from '../graph/GraphClient';
import { parse as parseYaml } from 'yaml';
import { CONFLICT_FIELDS } from '../model/conflictFields';
import { newUlid, parseNote, serializeNote } from '../model/note';

export type PullAction =
  | { kind: 'noop' }
  | { kind: 'create' } // new remote file: download
  | { kind: 'download' } // remote content changed, local clean
  | { kind: 'updateMeta' } // only name/eTag changed: take path + eTag, keep content/dirty, drop pendingRename
  | { kind: 'conflict' } // both changed content
  | { kind: 'deleteLocal' }
  | { kind: 'reuploadAsNew' } // remote deleted, local dirty (edit beats delete)
  | { kind: 'restoreLocal' }; // local deleted, remote content changed (edit beats delete)

export type PushAction = 'uploadNew' | 'rename' | 'uploadExisting' | 'deleteRemote' | 'purgeLocal';

export function decidePull(local: FileRecord | null, remote: RemoteItem): PullAction {
  if (!local) return { kind: remote.deleted ? 'noop' : 'create' };
  if (remote.deleted) {
    if (local.deleted) return { kind: 'deleteLocal' };
    return { kind: local.dirty ? 'reuploadAsNew' : 'deleteLocal' };
  }
  const contentChanged = remote.cTag !== local.remoteCTag;
  if (local.deleted) return { kind: contentChanged ? 'restoreLocal' : 'noop' };
  if (contentChanged) return { kind: local.dirty ? 'conflict' : 'download' };
  // Same cTag and same eTag: nothing changed remotely, whatever local.path says (a pending local rename must survive).
  if (remote.eTag !== local.remoteETag) return { kind: 'updateMeta' };
  return { kind: 'noop' };
}

export function decidePush(local: FileRecord): PushAction[] {
  if (local.deleted) return local.driveItemId ? ['deleteRemote', 'purgeLocal'] : ['purgeLocal'];
  if (!local.driveItemId) return ['uploadNew'];
  const out: PushAction[] = [];
  if (local.pendingRename) out.push('rename');
  if (local.dirty) out.push('uploadExisting');
  return out;
}

// parseNote only keeps string ids; a hand-edited numeric id still needs to be recorded in conflictOf.
function rawId(text: string, parsedId: string | null): string | null {
  if (parsedId) return parsedId;
  const m = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
  if (!m) return null;
  try {
    const d = parseYaml(m[1]) as { id?: unknown } | null;
    const v = d && typeof d === 'object' ? d.id : null;
    return v === null || v === undefined || v === '' ? null : String(v);
  } catch {
    return null;
  }
}

const p2 = (n: number) => String(n).padStart(2, '0');

export function makeConflictCopy(
  localText: string,
  originalPath: string,
  deviceTag: string,
  date: Date,
  /** The id of the file that keeps the other version, when it differs from localText's own id. */
  originalId?: string | null,
  /** What clashed (model/conflictFields.ts), when it was not the whole file. */
  fields?: string[],
): { path: string; content: string } {
  const slash = originalPath.lastIndexOf('/');
  const folder = slash >= 0 ? originalPath.slice(0, slash + 1) : '';
  const file = originalPath.slice(slash + 1);
  const base = file.replace(/\.md$/i, '');
  const stamp = `${date.getFullYear()}-${p2(date.getMonth() + 1)}-${p2(date.getDate())} ${p2(date.getHours())}${p2(date.getMinutes())}`;
  const parsed = parseNote(localText);
  const extra = { ...parsed.extra };
  const origId = originalId || rawId(localText, parsed.id);
  if (origId) extra.conflictOf = origId;
  if (fields) extra[CONFLICT_FIELDS] = fields;
  const content = serializeNote({
    ...parsed,
    id: newUlid(date.getTime()),
    created: parsed.created ?? date.toISOString(),
    extra,
  });
  return { path: `${folder}${base} (conflict ${deviceTag} ${stamp}).md`, content };
}
