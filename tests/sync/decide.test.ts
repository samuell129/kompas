import { decidePull, decidePush, makeConflictCopy } from '../../src/sync/decide';
import { parseNote } from '../../src/model/note';
import type { FileRecord } from '../../src/model/types';
import type { RemoteItem } from '../../src/graph/GraphClient';

const rec = (o: Partial<FileRecord> = {}): FileRecord => ({
  localId: 'L1', driveItemId: 'D1', path: 'notes/a.md', content: 'x', baseContent: 'x',
  remoteETag: 'e1', remoteCTag: 'c1', dirty: false, pendingRename: null, deleted: false, ...o,
});
const rem = (o: Partial<RemoteItem> = {}): RemoteItem => ({
  id: 'D1', path: 'notes/a.md', eTag: 'e1', cTag: 'c1', deleted: false, ...o,
});
const kind = (l: FileRecord | null, r: RemoteItem) => decidePull(l, r).kind;

describe('decidePull', () => {
  it('null + live remote -> create', () => expect(kind(null, rem())).toBe('create'));
  it('null + deleted remote -> noop', () => expect(kind(null, rem({ deleted: true, path: '' }))).toBe('noop'));
  it('clean same cTag same path -> noop', () => expect(kind(rec(), rem())).toBe('noop'));
  it('clean, same cTag, other path -> updateMeta', () =>
    expect(kind(rec(), rem({ path: 'notes/b.md' }))).toBe('updateMeta'));
  it('dirty, same cTag, other path -> updateMeta', () =>
    expect(kind(rec({ dirty: true, pendingRename: 'notes/c.md' }), rem({ path: 'notes/b.md' }))).toBe('updateMeta'));
  it('paths compare case-sensitively', () =>
    expect(kind(rec(), rem({ path: 'notes/A.md' }))).toBe('updateMeta'));
  it('same cTag, same path, other eTag -> updateMeta', () =>
    expect(kind(rec(), rem({ eTag: 'e2' }))).toBe('updateMeta'));
  it('clean, other cTag -> download', () => expect(kind(rec(), rem({ cTag: 'c2' }))).toBe('download'));
  it('dirty, other cTag -> conflict', () =>
    expect(kind(rec({ dirty: true }), rem({ cTag: 'c2' }))).toBe('conflict'));
  it('clean + remote deleted -> deleteLocal', () =>
    expect(kind(rec(), rem({ deleted: true, path: '' }))).toBe('deleteLocal'));
  it('dirty + remote deleted -> reuploadAsNew', () =>
    expect(kind(rec({ dirty: true }), rem({ deleted: true, path: '' }))).toBe('reuploadAsNew'));
  it('deleted + same cTag -> noop', () =>
    expect(kind(rec({ deleted: true }), rem())).toBe('noop'));
  it('deleted + same cTag, other path -> noop', () =>
    expect(kind(rec({ deleted: true }), rem({ path: 'notes/z.md' }))).toBe('noop'));
  it('deleted + other cTag -> restoreLocal', () =>
    expect(kind(rec({ deleted: true }), rem({ cTag: 'c2' }))).toBe('restoreLocal'));
  it('deleted + remote deleted -> deleteLocal', () =>
    expect(kind(rec({ deleted: true }), rem({ deleted: true, path: '' }))).toBe('deleteLocal'));
  it('after full re-scan: clean, same cTag -> noop', () =>
    expect(kind(rec(), rem({ eTag: 'e1', cTag: 'c1' }))).toBe('noop'));
});

describe('decidePush', () => {
  it('no driveItemId -> uploadNew', () =>
    expect(decidePush(rec({ driveItemId: null, dirty: true }))).toEqual(['uploadNew']));
  it('no driveItemId ignores pendingRename', () =>
    expect(decidePush(rec({ driveItemId: null, pendingRename: 'notes/q.md' }))).toEqual(['uploadNew']));
  it('pendingRename + dirty -> rename, uploadExisting', () =>
    expect(decidePush(rec({ dirty: true, pendingRename: 'notes/b.md' }))).toEqual(['rename', 'uploadExisting']));
  it('only pendingRename -> rename', () =>
    expect(decidePush(rec({ pendingRename: 'notes/b.md' }))).toEqual(['rename']));
  it('only dirty -> uploadExisting', () => expect(decidePush(rec({ dirty: true }))).toEqual(['uploadExisting']));
  it('deleted without driveItemId -> purgeLocal', () =>
    expect(decidePush(rec({ deleted: true, driveItemId: null }))).toEqual(['purgeLocal']));
  it('deleted with driveItemId -> deleteRemote, purgeLocal', () =>
    expect(decidePush(rec({ deleted: true }))).toEqual(['deleteRemote', 'purgeLocal']));
  it('clean -> []', () => expect(decidePush(rec())).toEqual([]));
});

describe('makeConflictCopy', () => {
  const id = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
  const text = `---\nid: ${id}\ntype: note\ncreated: 2026-12-06T10:00:00.000Z\ncolor: red\n---\nline1\r\nline2 \n`;
  const date = new Date(2026, 11, 6, 14, 32, 5);
  it('builds path, new id, conflictOf, same body', () => {
    const c = makeConflictCopy(text, 'notes/a.md', 'iphone', date);
    expect(c.path).toBe('notes/a (conflict iphone 2026-12-06 1432).md');
    const p = parseNote(c.content);
    expect(p.id).not.toBe(id);
    expect(p.id).toBeTruthy();
    expect(p.extra.conflictOf).toBe(id);
    expect(p.extra.color).toBe('red');
    expect(p.body).toBe('line1\r\nline2 \n');
  });
  it('pads single digits', () => {
    const c = makeConflictCopy(text, 'inbox/x.md', 'pc', new Date(2026, 0, 2, 3, 4));
    expect(c.path).toBe('inbox/x (conflict pc 2026-01-02 0304).md');
  });
  it('text without id omits conflictOf', () => {
    const c = makeConflictCopy('plain', 'notes/a.md', 'pc', date);
    const p = parseNote(c.content);
    expect(p.id).toBeTruthy();
    expect(p.extra.conflictOf).toBeUndefined();
    expect(p.body).toBe('plain');
  });
});
