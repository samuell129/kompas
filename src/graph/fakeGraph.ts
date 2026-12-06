import {
  GraphClient,
  NameConflict,
  NotFound,
  PreconditionFailed,
  RemoteItem,
  ResyncRequired,
} from './GraphClient';

interface Entry {
  id: string;
  path: string;
  content: string;
  eTag: string;
  cTag: string;
  deleted: boolean;
  changedAt: number; // change counter value of the last change
}

export type FakeGraph = GraphClient & {
  edit(path: string, content: string): void; // simulate another device
  removePath(path: string): void;
  expireDelta(): void; // next delta(link) with a non-null link throws ResyncRequired
};

const LINK_PREFIX = 'fake-delta:';

export function createFakeGraph(): FakeGraph {
  const entries = new Map<string, Entry>();
  let counter = 0; // change counter; also source of ids and tags
  let nextId = 0;
  let expired = false;

  const key = (p: string) => p.toLowerCase();
  const live = () => [...entries.values()].filter((e) => !e.deleted);
  const findPath = (p: string) => live().find((e) => key(e.path) === key(p));
  const tag = () => String(++counter);
  const toItem = (e: Entry): RemoteItem => ({
    id: e.id,
    path: e.path,
    eTag: e.eTag,
    cTag: e.cTag,
    deleted: e.deleted,
  });
  const get = (id: string): Entry => {
    const e = entries.get(id);
    if (!e || e.deleted) throw new NotFound(`404 item not found: ${id}`);
    return e;
  };
  const touch = (e: Entry, contentChanged: boolean) => {
    e.eTag = tag();
    if (contentChanged) e.cTag = tag();
    e.changedAt = counter;
  };

  return {
    async delta(deltaLink) {
      if (deltaLink === null) {
        return { items: live().map(toItem), deltaLink: LINK_PREFIX + counter };
      }
      if (expired) {
        expired = false;
        throw new ResyncRequired();
      }
      const since = Number(deltaLink.slice(LINK_PREFIX.length));
      const items = [...entries.values()].filter((e) => e.changedAt > since).map(toItem);
      return { items, deltaLink: LINK_PREFIX + counter };
    },
    async download(id) {
      return get(id).content;
    },
    async getItem(id) {
      return toItem(get(id));
    },
    async getByPath(path) {
      const e = findPath(path);
      return e ? toItem(e) : null;
    },
    async uploadNew(path, content) {
      if (findPath(path)) throw new NameConflict();
      const e: Entry = {
        id: `item-${++nextId}`,
        path,
        content,
        eTag: '',
        cTag: '',
        deleted: false,
        changedAt: 0,
      };
      touch(e, true);
      entries.set(e.id, e);
      return toItem(e);
    },
    async uploadExisting(id, content, eTag) {
      const e = get(id);
      if (e.eTag !== eTag) throw new PreconditionFailed();
      e.content = content;
      touch(e, true);
      return toItem(e);
    },
    async rename(id, newPath) {
      const e = get(id);
      if (e.path === newPath) return toItem(e);
      const other = findPath(newPath);
      if (other && other.id !== id) throw new NameConflict();
      e.path = newPath;
      touch(e, false);
      return toItem(e);
    },
    async remove(id) {
      const e = get(id);
      e.deleted = true;
      touch(e, false);
    },
    edit(path, content) {
      const e = findPath(path);
      if (!e) throw new Error(`edit: no item at ${path}`);
      e.content = content;
      touch(e, true);
    },
    removePath(path) {
      const e = findPath(path);
      if (!e) throw new Error(`removePath: no item at ${path}`);
      e.deleted = true;
      touch(e, false);
    },
    expireDelta() {
      expired = true;
    },
  };
}
