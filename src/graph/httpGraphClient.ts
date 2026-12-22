import { Unauthorized } from '../auth/types';
import {
  GraphClient,
  NameConflict,
  NotFound,
  Offline,
  PreconditionFailed,
  RemoteItem,
  ResyncRequired,
} from './GraphClient';

// Parent chain does not lead to the app folder (item moved out). delta() lets it propagate.
class OutsideAppFolder extends Error {}

const ROOT = 'https://graph.microsoft.com/v1.0/me/drive';
const APPROOT = `${ROOT}/special/approot`;
const MD_TYPE = 'text/markdown; charset=utf-8';

// Graph may return parentReference.path URL-encoded.
function decodePath(path: string): string {
  return path
    .split('/')
    .map((seg) => {
      try {
        return decodeURIComponent(seg);
      } catch {
        return seg;
      }
    })
    .join('/');
}

function encodePath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/');
}

const LONGEST_WAIT_S = 60; // asked to wait longer: give up, the next sync tries again

export function createHttpGraphClient(
  getTokenRaw: (force?: boolean) => Promise<string>,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): GraphClient {
  /** fetch; when OneDrive is busy (429, 503) it waits as long as it is told to and asks once more. */
  async function patientFetch(url: string, init?: RequestInit): Promise<Response> {
    const ask = async () => {
      try {
        return await fetch(url, init);
      } catch (e) {
        if (e instanceof TypeError) throw new Offline(e.message);
        throw e;
      }
    };
    const res = await ask();
    if (res.status !== 429 && res.status !== 503) return res;
    const seconds = Number(res.headers?.get('Retry-After')) || 5;
    if (seconds > LONGEST_WAIT_S) return res;
    await sleep(seconds * 1000);
    return ask();
  }

  // A token refresh that fails for lack of network is Offline too (status 'offline', not 'error').
  async function getToken(force?: boolean): Promise<string> {
    try {
      return await getTokenRaw(force);
    } catch (e) {
      if (e instanceof TypeError) throw new Offline(e.message);
      throw e;
    }
  }

  async function request(
    url: string,
    init: { method?: string; headers?: Record<string, string>; body?: string } = {},
  ): Promise<Response> {
    let token = await getToken();
    for (let attempt = 0; ; attempt++) {
      const res = await patientFetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });
      if (res.status === 401) {
        if (attempt === 0) {
          token = await getToken(true);
          continue;
        }
        throw new Unauthorized();
      }
      return res;
    }
  }

  async function fail(res: Response): Promise<never> {
    const text = await res.text().catch(() => '');
    if (res.status === 404) throw new NotFound(`Graph request failed: 404 ${text}`);
    if (res.status === 409) throw new NameConflict(text || undefined);
    if (res.status === 412) throw new PreconditionFailed(text || undefined);
    if (res.status === 410 || /resyncRequired/i.test(text)) throw new ResyncRequired(text || undefined);
    throw new Error(`Graph request failed: ${res.status} ${text}`);
  }

  async function json(url: string, init?: Parameters<typeof request>[1]): Promise<any> {
    const res = await request(url, init);
    if (!res.ok) await fail(res);
    return res.json();
  }

  const itemUrl = (id: string) => `${ROOT}/items/${encodeURIComponent(id)}`;

  // Folder id -> approot-relative folder path ('' for approot itself).
  const folderCache = new Map<string, string>();
  let approotFullPath: string | null = null; // e.g. '/drive/root:/Apps/Kompas'
  let approotId: string | null = null;

  async function ensureApproot(): Promise<void> {
    if (approotId) return;
    const a = await json(`${APPROOT}?$select=id,name,parentReference`);
    approotId = a.id;
    folderCache.set(a.id, '');
    const pp: string | undefined = a.parentReference?.path;
    if (pp) approotFullPath = decodePath(`${pp}/${a.name}`);
  }

  // Approot-relative folder path (lower-cased) -> folder item id, for moves.
  const folderIds = new Map<string, string>();

  // Id of the folder at an approot-relative path, creating it (and its parents) if missing.
  async function folderId(folder: string): Promise<string> {
    if (folder === '') {
      await ensureApproot();
      return approotId!;
    }
    const k = folder.toLowerCase();
    const cached = folderIds.get(k);
    if (cached) return cached;
    const lookup = async (): Promise<string | null> => {
      const res = await request(`${APPROOT}:/${encodePath(folder)}?$select=id`);
      if (res.status === 404) return null;
      if (!res.ok) await fail(res);
      return (await res.json()).id;
    };
    let id = await lookup();
    if (!id) {
      const i = folder.lastIndexOf('/');
      const parent = i >= 0 ? folder.slice(0, i) : '';
      const name = folder.slice(i + 1);
      const url = parent === '' ? `${APPROOT}/children` : `${itemUrl(await folderId(parent))}/children`;
      const res = await request(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, folder: {}, '@microsoft.graph.conflictBehavior': 'fail' }),
      });
      if (res.status === 409) id = await lookup(); // created concurrently
      else if (!res.ok) await fail(res);
      else id = (await res.json()).id;
      if (!id) throw new Error(`Could not create folder ${folder}`);
    }
    folderIds.set(k, id);
    return id;
  }

  // Approot-relative folder path from an absolute Graph parent path, or null if not parseable.
  async function relFromPath(rawPath: string): Promise<string | null> {
    const p = decodePath(rawPath);
    const m = /^\/drive\/special\/approot:(.*)$/.exec(p);
    if (m) return m[1].replace(/^\//, '');
    if (p.startsWith('/drive/root:')) {
      await ensureApproot();
      if (approotFullPath) {
        if (p === approotFullPath) return '';
        if (p.startsWith(approotFullPath + '/')) return p.slice(approotFullPath.length + 1);
      }
    }
    return null;
  }

  // Folder path that contains `raw`. Throws if it cannot be resolved (never guesses root).
  async function parentFolderPath(raw: any, pending: Map<string, any>): Promise<string> {
    const ref = raw.parentReference;
    if (ref?.path) {
      const rel = await relFromPath(ref.path);
      if (rel !== null) return rel;
    }
    const pid: string | undefined = ref?.id;
    if (!pid) throw new OutsideAppFolder(`Cannot resolve parent folder of item ${raw.id}`);
    return folderPath(pid, pending);
  }

  async function folderPath(id: string, pending: Map<string, any>): Promise<string> {
    const cached = folderCache.get(id);
    if (cached !== undefined) return cached;
    await ensureApproot();
    const again = folderCache.get(id);
    if (again !== undefined) return again;
    let raw = pending.get(id);
    if (!raw) raw = await json(`${itemUrl(id)}?$select=id,name,parentReference`);
    const parent = await parentFolderPath(raw, pending);
    const full = parent ? `${parent}/${raw.name}` : raw.name;
    folderCache.set(id, full);
    return full;
  }

  // Returns null for folders and non-.md files. Deleted items (files or folders) are always
  // returned with path ''; the sync engine ignores deletions for ids it never recorded.
  async function toItem(raw: any, pending: Map<string, any> = new Map()): Promise<RemoteItem | null> {
    if (raw.deleted) {
      return { id: raw.id, path: '', eTag: raw.eTag ?? '', cTag: raw.cTag ?? '', deleted: true };
    }
    if (raw.folder || typeof raw.name !== 'string' || !raw.name.toLowerCase().endsWith('.md')) {
      return null;
    }
    const folder = await parentFolderPath(raw, pending);
    return {
      id: raw.id,
      path: folder ? `${folder}/${raw.name}` : raw.name,
      eTag: raw.eTag,
      cTag: raw.cTag,
      deleted: false,
    };
  }

  // Single-item calls: an item that is not a .md file inside the app folder is NotFound for us.
  async function mustItem(raw: any): Promise<RemoteItem> {
    let item: RemoteItem | null;
    try {
      item = await toItem(raw);
    } catch (e) {
      if (e instanceof OutsideAppFolder) throw new NotFound(e.message);
      throw e;
    }
    if (!item) throw new NotFound(`Item ${raw.id} is not a .md file`);
    return item;
  }

  const client: GraphClient = {
    async delta(deltaLink) {
      // A full listing starts a new sync relationship: GET approot first, which makes sure the
      // app folder exists on a fresh account (delta on a missing approot would fail).
      if (deltaLink === null) await ensureApproot();
      let url: string | null = deltaLink ?? `${APPROOT}/delta`;
      const items: RemoteItem[] = [];
      const pending = new Map<string, any>(); // folders seen in this delta, built before filtering
      while (url) {
        const page: any = await json(url);
        const values: any[] = page.value ?? [];
        // A changed folder (rename/move/delete) invalidates cached paths of it and its
        // descendants. Drop every non-approot entry (approot is the only '' path).
        if (values.some((r) => r.deleted || (r.folder && !r.root))) {
          for (const [k, v] of [...folderCache]) if (v !== '') folderCache.delete(k);
          folderIds.clear();
        }
        for (const raw of values) {
          if (raw.folder && !raw.deleted) {
            if (raw.root) folderCache.set(raw.id, '');
            else pending.set(raw.id, raw);
          }
        }
        for (const raw of values) {
          const item = await toItem(raw, pending);
          if (item) items.push(item);
        }
        if (page['@odata.nextLink']) {
          url = page['@odata.nextLink'];
        } else if (page['@odata.deltaLink']) {
          return { items, deltaLink: page['@odata.deltaLink'] };
        } else {
          throw new Error('Graph delta response had neither nextLink nor deltaLink');
        }
      }
      throw new Error('unreachable');
    },

    // Not GET /content: Graph answers it with a 302, and browsers refuse to follow a redirect
    // after a CORS preflight (needed because of the Authorization header). The pre-authenticated
    // downloadUrl is fetched WITHOUT Authorization (it must not receive the token).
    async download(id) {
      // No $select: personal OneDrive drops @microsoft.graph.downloadUrl from a $select response.
      const meta = await json(itemUrl(id));
      const url: string | undefined = meta?.['@microsoft.graph.downloadUrl'];
      // The item exists, so this is not a deletion: a plain error, retried on the next sync.
      if (!url) throw new Error(`Item ${id} has no download URL`);
      const res = await patientFetch(url);
      if (res.status === 404) throw new NotFound(`Download failed: 404`);
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`Download failed: ${res.status} ${text}`);
      }
      return res.text();
    },

    async getItem(id) {
      return await mustItem(await json(itemUrl(id)));
    },

    async getByPath(path) {
      const res = await request(`${APPROOT}:/${encodePath(path)}`);
      if (res.status === 404) return null;
      if (!res.ok) await fail(res);
      return await mustItem(await res.json());
    },

    async uploadNew(path, content) {
      return await mustItem(
        await json(
          `${APPROOT}:/${encodePath(path)}:/content?@microsoft.graph.conflictBehavior=fail`,
          { method: 'PUT', headers: { 'Content-Type': MD_TYPE }, body: content },
        ),
      );
    },

    async uploadExisting(id, content, eTag) {
      return await mustItem(
        await json(`${itemUrl(id)}/content`, {
          method: 'PUT',
          headers: { 'Content-Type': MD_TYPE, 'If-Match': eTag },
          body: content,
        }),
      );
    },

    async rename(id, newPath) {
      const current = await client.getItem(id);
      if (current.path === newPath) {
        return current;
      }
      const split = (p: string) => {
        const i = p.lastIndexOf('/');
        return i >= 0 ? { folder: p.slice(0, i), name: p.slice(i + 1) } : { folder: '', name: p };
      };
      const { folder, name } = split(newPath);
      const body: Record<string, unknown> = { name, '@microsoft.graph.conflictBehavior': 'fail' };
      if (split(current.path).folder.toLowerCase() !== folder.toLowerCase()) {
        body.parentReference = { id: await folderId(folder) };
      }
      const res = await request(itemUrl(id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (res.status === 404) {
        // getItem just confirmed the item exists, so a 404 here is about the target folder (or a
        // race); it must never look like a remote deletion to the sync engine.
        folderIds.clear();
        const text = await res.text().catch(() => '');
        throw new Error(`Rename failed: 404 ${text}`);
      }
      if (!res.ok) await fail(res);
      return await mustItem(await res.json());
    },

    async remove(id) {
      const res = await request(itemUrl(id), { method: 'DELETE' });
      if (!res.ok) await fail(res);
    },
  };
  return client;
}
