import type { FileRecord } from '../model/types';
import type { RemoteItem } from '../graph/GraphClient';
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
  if (remote.path !== local.path || remote.eTag !== local.remoteETag) return { kind: 'updateMeta' };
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

const p2 = (n: number) => String(n).padStart(2, '0');

export function makeConflictCopy(
  localText: string,
  originalPath: string,
  deviceTag: string,
  date: Date,
): { path: string; content: string } {
  const slash = originalPath.lastIndexOf('/');
  const folder = slash >= 0 ? originalPath.slice(0, slash + 1) : '';
  const file = originalPath.slice(slash + 1);
  const base = file.replace(/\.md$/i, '');
  const stamp = `${date.getFullYear()}-${p2(date.getMonth() + 1)}-${p2(date.getDate())} ${p2(date.getHours())}${p2(date.getMinutes())}`;
  const parsed = parseNote(localText);
  const extra = { ...parsed.extra };
  if (parsed.id) extra.conflictOf = parsed.id;
  const content = serializeNote({
    ...parsed,
    id: newUlid(),
    created: parsed.created ?? date.toISOString(),
    extra,
  });
  return { path: `${folder}${base} (conflict ${deviceTag} ${stamp}).md`, content };
}
