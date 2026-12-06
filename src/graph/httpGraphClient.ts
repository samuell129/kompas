import { Unauthorized } from '../auth/types';
import {
  GraphClient,
  NameConflict,
  Offline,
  PreconditionFailed,
  RemoteItem,
  ResyncRequired,
} from './GraphClient';

const ROOT = 'https://graph.microsoft.com/v1.0/me/drive';
const APPROOT = `${ROOT}/special/approot`;
const MD_TYPE = 'text/markdown; charset=utf-8';

function encodePath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/');
}

function toItem(raw: any): RemoteItem | null {
  if (raw.deleted) {
    return { id: raw.id, path: '', eTag: raw.eTag ?? '', cTag: raw.cTag ?? '', deleted: true };
  }
  if (raw.folder || typeof raw.name !== 'string' || !raw.name.toLowerCase().endsWith('.md')) {
    return null;
  }
  const parent: string = raw.parentReference?.path ?? '';
  const idx = parent.indexOf('approot:');
  const rel = idx >= 0 ? parent.slice(idx + 'approot:'.length).replace(/^\//, '') : '';
  return {
    id: raw.id,
    path: rel ? `${rel}/${raw.name}` : raw.name,
    eTag: raw.eTag,
    cTag: raw.cTag,
    deleted: false,
  };
}

function mustItem(raw: any): RemoteItem {
  const item = toItem(raw);
  if (!item) throw new Error('Graph returned an unexpected non-.md item');
  return item;
}

export function createHttpGraphClient(getToken: (force?: boolean) => Promise<string>): GraphClient {
  async function request(
    url: string,
    init: { method?: string; headers?: Record<string, string>; body?: string } = {},
  ): Promise<Response> {
    let token = await getToken();
    for (let attempt = 0; ; attempt++) {
      let res: Response;
      try {
        res = await fetch(url, {
          ...init,
          headers: { ...init.headers, Authorization: `Bearer ${token}` },
        });
      } catch (e) {
        if (e instanceof TypeError) throw new Offline(e.message);
        throw e;
      }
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

  const client: GraphClient = {
    async delta(deltaLink) {
      let url: string | null = deltaLink ?? `${APPROOT}/delta`;
      const items: RemoteItem[] = [];
      while (url) {
        const page: any = await json(url);
        for (const raw of page.value ?? []) {
          const item = toItem(raw);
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

    async download(id) {
      const res = await request(`${itemUrl(id)}/content`);
      if (!res.ok) await fail(res);
      return res.text();
    },

    async getItem(id) {
      return mustItem(await json(itemUrl(id)));
    },

    async getByPath(path) {
      const res = await request(`${APPROOT}:/${encodePath(path)}`);
      if (res.status === 404) return null;
      if (!res.ok) await fail(res);
      return mustItem(await res.json());
    },

    async uploadNew(path, content) {
      return mustItem(
        await json(
          `${APPROOT}:/${encodePath(path)}:/content?@microsoft.graph.conflictBehavior=fail`,
          { method: 'PUT', headers: { 'Content-Type': MD_TYPE }, body: content },
        ),
      );
    },

    async uploadExisting(id, content, eTag) {
      return mustItem(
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
      const slash = newPath.lastIndexOf('/');
      const folder = slash >= 0 ? newPath.slice(0, slash) : '';
      const name = newPath.slice(slash + 1);
      return mustItem(
        await json(itemUrl(id), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name,
            parentReference: { path: `/drive/special/approot:${folder ? `/${folder}` : ''}` },
            '@microsoft.graph.conflictBehavior': 'fail',
          }),
        }),
      );
    },

    async remove(id) {
      const res = await request(itemUrl(id), { method: 'DELETE' });
      if (!res.ok) await fail(res);
    },
  };
  return client;
}
