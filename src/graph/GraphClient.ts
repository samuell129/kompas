export interface RemoteItem {
  id: string;
  /**
   * Path relative to approot, e.g. 'notes/a.md'. Folders and non-.md files are never returned.
   * For deleted items (delta) the path may be '' because Graph does not reliably send
   * name/parentReference for them; use `id` to identify them.
   */
  path: string;
  eTag: string;
  cTag: string;
  deleted: boolean;
}

export class PreconditionFailed extends Error { // HTTP 412
  constructor(message = 'Precondition failed') {
    super(message);
    this.name = 'PreconditionFailed';
    Object.setPrototypeOf(this, PreconditionFailed.prototype);
  }
}

export class NameConflict extends Error { // HTTP 409
  constructor(message = 'Name conflict') {
    super(message);
    this.name = 'NameConflict';
    Object.setPrototypeOf(this, NameConflict.prototype);
  }
}

export class ResyncRequired extends Error { // HTTP 410 on delta
  constructor(message = 'Resync required') {
    super(message);
    this.name = 'ResyncRequired';
    Object.setPrototypeOf(this, ResyncRequired.prototype);
  }
}

/**
 * HTTP 404, or an item that is no longer a .md file inside the app folder (renamed to another
 * extension, moved out). For a known record the sync engine treats it as a remote deletion.
 */
export class NotFound extends Error {
  constructor(message = 'Not found') {
    super(message);
    this.name = 'NotFound';
    Object.setPrototypeOf(this, NotFound.prototype);
  }
}

export class Offline extends Error { // fetch threw
  constructor(message = 'Offline') {
    super(message);
    this.name = 'Offline';
    Object.setPrototypeOf(this, Offline.prototype);
  }
}

export interface GraphClient {
  /** Follows nextLink pages. delta(null) is a full listing. */
  delta(deltaLink: string | null): Promise<{ items: RemoteItem[]; deltaLink: string }>;
  download(id: string): Promise<string>;
  getItem(id: string): Promise<RemoteItem>;
  getByPath(path: string): Promise<RemoteItem | null>;
  /** conflictBehavior=fail: NameConflict if the path exists. */
  uploadNew(path: string, content: string): Promise<RemoteItem>;
  /** If-Match eTag: PreconditionFailed when stale. */
  uploadExisting(id: string, content: string, eTag: string): Promise<RemoteItem>;
  /** Renames and/or moves. newPath is relative to approot, e.g. 'notes/groceries.md'. NameConflict if taken. */
  rename(id: string, newPath: string): Promise<RemoteItem>;
  remove(id: string): Promise<void>;
}
