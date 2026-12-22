import { createHttpGraphClient } from '../../src/graph/httpGraphClient';
import {
  NameConflict,
  NotFound,
  Offline,
  PreconditionFailed,
  ResyncRequired,
} from '../../src/graph/GraphClient';
import { Unauthorized } from '../../src/auth/types';

const BASE = 'https://graph.microsoft.com/v1.0/me/drive/special/approot';

function res(status: number, body: unknown = {}, text?: string) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => text ?? JSON.stringify(body),
  } as unknown as Response;
}
const item = (over: object = {}) => ({
  id: 'i1',
  name: 'a.md',
  eTag: 'e1',
  cTag: 'c1',
  file: {},
  parentReference: { path: '/drive/special/approot:/notes' },
  ...over,
});

let fetchMock: jest.Mock;
beforeEach(() => {
  fetchMock = jest.fn();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

describe('httpGraphClient', () => {
  it('401 refreshes token once then succeeds', async () => {
    const getToken = jest.fn(async (force?: boolean) => (force ? 'new' : 'old'));
    fetchMock.mockResolvedValueOnce(res(401)).mockResolvedValueOnce(res(200, item()));
    const g = createHttpGraphClient(getToken);
    const r = await g.getItem('i1');
    expect(r).toEqual({ id: 'i1', path: 'notes/a.md', eTag: 'e1', cTag: 'c1', deleted: false });
    expect(getToken).toHaveBeenCalledWith(true);
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer old');
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer new');
  });

  it('two 401s throw Unauthorized', async () => {
    fetchMock.mockResolvedValue(res(401));
    const g = createHttpGraphClient(async () => 't');
    await expect(g.getItem('i1')).rejects.toBeInstanceOf(Unauthorized);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('412 maps to PreconditionFailed and sends If-Match', async () => {
    fetchMock.mockResolvedValueOnce(res(412));
    const g = createHttpGraphClient(async () => 't');
    await expect(g.uploadExisting('i1', 'x', 'etag1')).rejects.toBeInstanceOf(PreconditionFailed);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://graph.microsoft.com/v1.0/me/drive/items/i1/content');
    expect(init.method).toBe('PUT');
    expect(init.headers['If-Match']).toBe('etag1');
    expect(init.headers['Content-Type']).toBe('text/markdown; charset=utf-8');
    expect(init.body).toBe('x');
  });

  it('409 maps to NameConflict; uploadNew uses path addressing with conflictBehavior=fail', async () => {
    fetchMock.mockResolvedValueOnce(res(409));
    const g = createHttpGraphClient(async () => 't');
    await expect(g.uploadNew('inbox/my note.md', 'x')).rejects.toBeInstanceOf(NameConflict);
    expect(fetchMock.mock.calls[0][0]).toBe(
      `${BASE}:/inbox/my%20note.md:/content?@microsoft.graph.conflictBehavior=fail`,
    );
  });

  it('fetch TypeError maps to Offline', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
    const g = createHttpGraphClient(async () => 't');
    await expect(g.getItem('i1')).rejects.toBeInstanceOf(Offline);
  });

  it('a token refresh failing with TypeError (no network) maps to Offline', async () => {
    const g = createHttpGraphClient(async () => {
      throw new TypeError('Network request failed');
    });
    await expect(g.getItem('i1')).rejects.toBeInstanceOf(Offline);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('other non-2xx throws Error with status and body', async () => {
    fetchMock.mockResolvedValueOnce(res(500, {}, 'boom'));
    const g = createHttpGraphClient(async () => 't');
    await expect(g.getItem('i1')).rejects.toThrow(/500.*boom/);
  });

  it('getItem: 404 throws NotFound', async () => {
    fetchMock.mockResolvedValueOnce(res(404, {}, 'itemNotFound'));
    const g = createHttpGraphClient(async () => 't');
    await expect(g.getItem('i1')).rejects.toBeInstanceOf(NotFound);
  });

  it('getItem: an item that is no longer .md throws NotFound', async () => {
    fetchMock.mockResolvedValueOnce(res(200, item({ name: 'a.txt' })));
    const g = createHttpGraphClient(async () => 't');
    await expect(g.getItem('i1')).rejects.toBeInstanceOf(NotFound);
  });

  it('getByPath returns null on 404', async () => {
    fetchMock.mockResolvedValueOnce(res(404));
    const g = createHttpGraphClient(async () => 't');
    expect(await g.getByPath('notes/a.md')).toBeNull();
    expect(fetchMock.mock.calls[0][0]).toBe(`${BASE}:/notes/a.md`);
  });

  it('download GETs the downloadUrl (authorized) then fetches it without Authorization', async () => {
    fetchMock
      .mockResolvedValueOnce(res(200, { id: 'i1', '@microsoft.graph.downloadUrl': 'https://dl.example/x' }))
      .mockResolvedValueOnce(res(200, {}, 'héllo'));
    const g = createHttpGraphClient(async () => 't');
    expect(await g.download('i1')).toBe('héllo');
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://graph.microsoft.com/v1.0/me/drive/items/i1',
    );
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer t');
    expect(fetchMock.mock.calls[1][0]).toBe('https://dl.example/x');
    const init = fetchMock.mock.calls[1][1] ?? {};
    expect(init.headers?.Authorization).toBeUndefined();
  });

  it('download: item 404 or content 404 throw NotFound; missing downloadUrl is a plain error', async () => {
    const g = createHttpGraphClient(async () => 't');
    fetchMock.mockResolvedValueOnce(res(404));
    await expect(g.download('i1')).rejects.toBeInstanceOf(NotFound);
    fetchMock.mockResolvedValueOnce(res(200, { id: 'i1' }));
    const missing = await g.download('i1').catch((x) => x);
    expect(missing).toBeInstanceOf(Error);
    expect(missing).not.toBeInstanceOf(NotFound);
    fetchMock
      .mockResolvedValueOnce(res(200, { id: 'i1', '@microsoft.graph.downloadUrl': 'https://dl.example/x' }))
      .mockResolvedValueOnce(res(404));
    await expect(g.download('i1')).rejects.toBeInstanceOf(NotFound);
  });

  it('download: TypeError on the content fetch maps to Offline; other failures are plain errors', async () => {
    const g = createHttpGraphClient(async () => 't');
    fetchMock
      .mockResolvedValueOnce(res(200, { id: 'i1', '@microsoft.graph.downloadUrl': 'https://dl.example/x' }))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(g.download('i1')).rejects.toBeInstanceOf(Offline);
    fetchMock
      .mockResolvedValueOnce(res(200, { id: 'i1', '@microsoft.graph.downloadUrl': 'https://dl.example/x' }))
      .mockResolvedValueOnce(res(500, {}, 'boom'));
    const e = await g.download('i1').catch((x) => x);
    expect(e).toBeInstanceOf(Error);
    expect(e).not.toBeInstanceOf(NotFound);
    expect(e.message).toMatch(/500/);
  });

  it('delta follows @odata.nextLink and returns @odata.deltaLink, filtering folders and non-md', async () => {
    fetchMock
      .mockResolvedValueOnce(res(200, { id: 'AR', name: 'Kompas', parentReference: { path: '/drive/root:/Apps' } }))
      .mockResolvedValueOnce(
        res(200, {
          value: [
            item({ id: 'a', name: 'a.md' }),
            {
              id: 'f',
              name: 'notes',
              folder: {},
              eTag: 'x',
              cTag: 'y',
              parentReference: { path: '/drive/special/approot:' },
            },
          ],
          '@odata.nextLink': 'https://graph.microsoft.com/next1',
        }),
      )
      .mockResolvedValueOnce(
        res(200, {
          value: [
            item({ id: 'b', name: 'b.txt' }),
            item({ id: 'c', name: 'c.md', parentReference: { path: '/drive/special/approot:' } }),
            { id: 'd', deleted: { state: 'deleted' }, eTag: 'e', cTag: 'c' },
          ],
          '@odata.deltaLink': 'https://graph.microsoft.com/delta2',
        }),
      );
    const g = createHttpGraphClient(async () => 't');
    const r = await g.delta(null);
    expect(fetchMock.mock.calls[0][0]).toBe(`${BASE}?$select=id,name,parentReference`);
    expect(fetchMock.mock.calls[1][0]).toBe(`${BASE}/delta`);
    expect(fetchMock.mock.calls[2][0]).toBe('https://graph.microsoft.com/next1');
    expect(r.deltaLink).toBe('https://graph.microsoft.com/delta2');
    expect(r.items.map((i) => [i.id, i.path, i.deleted])).toEqual([
      ['a', 'notes/a.md', false],
      ['c', 'c.md', false],
      ['d', '', true],
    ]);
  });

  it('first delta (no link) GETs approot once beforehand so the app folder exists', async () => {
    const ar = { id: 'AR', name: 'Kompas', parentReference: { path: '/drive/root:/Apps' } };
    const page = { value: [], '@odata.deltaLink': 'https://graph.microsoft.com/d' };
    fetchMock
      .mockResolvedValueOnce(res(200, ar))
      .mockResolvedValueOnce(res(200, page))
      .mockResolvedValueOnce(res(200, page))
      .mockResolvedValueOnce(res(200, page));
    const g = createHttpGraphClient(async () => 't');
    await g.delta(null);
    await g.delta(null);
    await g.delta('https://graph.microsoft.com/d');
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual([
      `${BASE}?$select=id,name,parentReference`,
      `${BASE}/delta`,
      `${BASE}/delta`,
      'https://graph.microsoft.com/d',
    ]);
  });

  it('delta with a link uses it; 410 and resyncRequired map to ResyncRequired', async () => {
    fetchMock.mockResolvedValueOnce(res(410));
    const g = createHttpGraphClient(async () => 't');
    await expect(g.delta('https://graph.microsoft.com/old')).rejects.toBeInstanceOf(ResyncRequired);
    expect(fetchMock.mock.calls[0][0]).toBe('https://graph.microsoft.com/old');
    fetchMock.mockResolvedValueOnce(res(400, { error: { code: 'resyncRequired' } }));
    await expect(g.delta('https://graph.microsoft.com/old')).rejects.toBeInstanceOf(ResyncRequired);
  });

  it('rename into an existing folder resolves its id and PATCHes parentReference.id; same path is a no-op', async () => {
    fetchMock
      .mockResolvedValueOnce(res(200, item()))
      .mockResolvedValueOnce(res(200, { id: 'INBOX' }))
      .mockResolvedValueOnce(
        res(200, item({ name: 'g.md', parentReference: { path: '/drive/special/approot:/inbox' } })),
      );
    const g = createHttpGraphClient(async () => 't');
    const r = await g.rename('i1', 'inbox/g.md');
    expect(r.path).toBe('inbox/g.md');
    expect(fetchMock.mock.calls[1][0]).toBe(`${BASE}:/inbox?$select=id`);
    const [url, init] = fetchMock.mock.calls[2];
    expect(url).toBe('https://graph.microsoft.com/v1.0/me/drive/items/i1');
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body)).toEqual({
      name: 'g.md',
      parentReference: { id: 'INBOX' },
      '@microsoft.graph.conflictBehavior': 'fail',
    });

    fetchMock.mockReset();
    fetchMock.mockResolvedValueOnce(res(200, item()));
    const same = await g.rename('i1', 'notes/a.md');
    expect(same.path).toBe('notes/a.md');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // folder id is cached
    fetchMock.mockReset();
    fetchMock
      .mockResolvedValueOnce(res(200, item()))
      .mockResolvedValueOnce(
        res(200, item({ name: 'h.md', parentReference: { path: '/drive/special/approot:/inbox' } })),
      );
    expect((await g.rename('i1', 'inbox/h.md')).path).toBe('inbox/h.md');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).parentReference).toEqual({ id: 'INBOX' });
  });

  it('rename creates a missing target folder (POST approot/children, conflictBehavior=fail)', async () => {
    fetchMock
      .mockResolvedValueOnce(res(200, item()))
      .mockResolvedValueOnce(res(404))
      .mockResolvedValueOnce(res(201, { id: 'NEWF', name: 'inbox', folder: {} }))
      .mockResolvedValueOnce(
        res(200, item({ name: 'g.md', parentReference: { path: '/drive/special/approot:/inbox' } })),
      );
    const g = createHttpGraphClient(async () => 't');
    expect((await g.rename('i1', 'inbox/g.md')).path).toBe('inbox/g.md');
    const [url, init] = fetchMock.mock.calls[2];
    expect(url).toBe(`${BASE}/children`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({
      name: 'inbox',
      folder: {},
      '@microsoft.graph.conflictBehavior': 'fail',
    });
    expect(JSON.parse(fetchMock.mock.calls[3][1].body).parentReference).toEqual({ id: 'NEWF' });
  });

  it('rename: folder created concurrently (409) is re-read', async () => {
    fetchMock
      .mockResolvedValueOnce(res(200, item()))
      .mockResolvedValueOnce(res(404))
      .mockResolvedValueOnce(res(409))
      .mockResolvedValueOnce(res(200, { id: 'RACE' }))
      .mockResolvedValueOnce(
        res(200, item({ name: 'g.md', parentReference: { path: '/drive/special/approot:/inbox' } })),
      );
    const g = createHttpGraphClient(async () => 't');
    await g.rename('i1', 'inbox/g.md');
    expect(JSON.parse(fetchMock.mock.calls[4][1].body).parentReference).toEqual({ id: 'RACE' });
  });

  it('rename within the same folder PATCHes the name only', async () => {
    fetchMock
      .mockResolvedValueOnce(res(200, item()))
      .mockResolvedValueOnce(res(200, item({ name: 'b.md' })));
    const g = createHttpGraphClient(async () => 't');
    expect((await g.rename('i1', 'notes/b.md')).path).toBe('notes/b.md');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
      name: 'b.md',
      '@microsoft.graph.conflictBehavior': 'fail',
    });
  });

  it('rename to approot level uses the approot id', async () => {
    fetchMock
      .mockResolvedValueOnce(res(200, item()))
      .mockResolvedValueOnce(res(200, { id: 'AR', name: 'Kompas', parentReference: { path: '/drive/root:/Apps' } }))
      .mockResolvedValueOnce(res(200, item({ name: 'a.md', parentReference: { path: '/drive/special/approot:' } })));
    const g = createHttpGraphClient(async () => 't');
    expect((await g.rename('i1', 'a.md')).path).toBe('a.md');
    expect(JSON.parse(fetchMock.mock.calls[2][1].body).parentReference).toEqual({ id: 'AR' });
  });

  it('rename: a 404 from the PATCH is a plain error, not NotFound (item was just confirmed)', async () => {
    fetchMock
      .mockResolvedValueOnce(res(200, item()))
      .mockResolvedValueOnce(res(200, { id: 'INBOX' }))
      .mockResolvedValueOnce(res(404, {}, 'itemNotFound'));
    const g = createHttpGraphClient(async () => 't');
    const e = await g.rename('i1', 'inbox/g.md').catch((x) => x);
    expect(e).toBeInstanceOf(Error);
    expect(e).not.toBeInstanceOf(NotFound);
    // the cached folder id is dropped so the next attempt re-resolves it
    fetchMock.mockReset();
    fetchMock
      .mockResolvedValueOnce(res(200, item()))
      .mockResolvedValueOnce(res(200, { id: 'INBOX2' }))
      .mockResolvedValueOnce(res(200, item({ name: 'g.md', parentReference: { path: '/drive/special/approot:/inbox' } })));
    await g.rename('i1', 'inbox/g.md');
    expect(JSON.parse(fetchMock.mock.calls[2][1].body).parentReference).toEqual({ id: 'INBOX2' });
  });

  it('remove DELETEs and accepts 204', async () => {
    fetchMock.mockResolvedValueOnce(res(204));
    const g = createHttpGraphClient(async () => 't');
    await g.remove('i1');
    expect(fetchMock.mock.calls[0][1].method).toBe('DELETE');
  });

  describe('delta paths without parentReference.path', () => {
    const approot = { id: 'AR', name: 'Kompas', parentReference: { path: '/drive/root:/Apps' } };
    const file = (over: object = {}) => ({
      id: 'f1',
      name: 'a.md',
      eTag: 'e',
      cTag: 'c',
      file: {},
      parentReference: { id: 'D1' },
      ...over,
    });
    const folder = { id: 'D1', name: 'notes', folder: {}, parentReference: { id: 'AR' } };

    it('resolves via folder items in the same page', async () => {
      fetchMock
        .mockResolvedValueOnce(res(200, approot))
        .mockResolvedValueOnce(
          res(200, { value: [file(), folder], '@odata.deltaLink': 'https://graph.microsoft.com/d' }),
        );
      const g = createHttpGraphClient(async () => 't');
      const r = await g.delta(null);
      expect(r.items.map((i) => i.path)).toEqual(['notes/a.md']);
    });

    it('looks up the parent when it is not in the page', async () => {
      fetchMock
        .mockResolvedValueOnce(res(200, approot))
        .mockResolvedValueOnce(
          res(200, { value: [file()], '@odata.deltaLink': 'https://graph.microsoft.com/d' }),
        )
        .mockResolvedValueOnce(res(200, folder));
      const g = createHttpGraphClient(async () => 't');
      const r = await g.delta(null);
      expect(r.items.map((i) => i.path)).toEqual(['notes/a.md']);
      expect(fetchMock.mock.calls[0][0]).toBe(`${BASE}?$select=id,name,parentReference`);
      expect(fetchMock.mock.calls[1][0]).toBe(`${BASE}/delta`);
      expect(fetchMock.mock.calls[2][0]).toBe(
        'https://graph.microsoft.com/v1.0/me/drive/items/D1?$select=id,name,parentReference',
      );
    });

    it('accepts the /drive/root:/Apps/<name> path form', async () => {
      fetchMock
        .mockResolvedValueOnce(res(200, approot))
        .mockResolvedValueOnce(
          res(200, {
            value: [file({ parentReference: { id: 'D1', path: '/drive/root:/Apps/Kompas/notes' } })],
            '@odata.deltaLink': 'https://graph.microsoft.com/d',
          }),
        );
      const g = createHttpGraphClient(async () => 't');
      expect((await g.delta(null)).items.map((i) => i.path)).toEqual(['notes/a.md']);
    });

    it('throws instead of guessing a root path when the parent is outside approot', async () => {
      fetchMock
        .mockResolvedValueOnce(res(200, approot))
        .mockResolvedValueOnce(
          res(200, { value: [file()], '@odata.deltaLink': 'https://graph.microsoft.com/d' }),
        )
        .mockResolvedValueOnce(res(200, { id: 'D1', name: 'x', parentReference: {} }));
      const g = createHttpGraphClient(async () => 't');
      await expect(g.delta(null)).rejects.toThrow(/Cannot resolve/);
    });

    it('getItem of an item moved out of approot throws NotFound', async () => {
      fetchMock
        .mockResolvedValueOnce(res(200, file()))
        .mockResolvedValueOnce(res(200, approot))
        .mockResolvedValueOnce(res(200, { id: 'D1', name: 'x', parentReference: {} }));
      const g = createHttpGraphClient(async () => 't');
      await expect(g.getItem('i1')).rejects.toBeInstanceOf(NotFound);
    });

    it('rename same-path check uses the resolved path', async () => {
      fetchMock
        .mockResolvedValueOnce(res(200, file()))
        .mockResolvedValueOnce(res(200, approot))
        .mockResolvedValueOnce(res(200, folder));
      const g = createHttpGraphClient(async () => 't');
      const r = await g.rename('f1', 'notes/a.md');
      expect(r.path).toBe('notes/a.md');
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    it('invalidates cached folder paths when a folder is renamed in a later delta', async () => {
      const dl = { '@odata.deltaLink': 'https://graph.microsoft.com/d' };
      fetchMock
        .mockResolvedValueOnce(res(200, approot))
        .mockResolvedValueOnce(res(200, { value: [file(), folder], ...dl }))
        .mockResolvedValueOnce(
          res(200, { value: [file(), { ...folder, name: 'docs' }], ...dl }),
        );
      const g = createHttpGraphClient(async () => 't');
      expect((await g.delta(null)).items[0].path).toBe('notes/a.md');
      expect((await g.delta('https://graph.microsoft.com/d')).items[0].path).toBe('docs/a.md');
    });

    it('approot item in a page is not a folder prefix; file directly in approot is x.md', async () => {
      fetchMock.mockResolvedValueOnce(res(200, approot)).mockResolvedValueOnce(
        res(200, {
          value: [
            { id: 'AR', name: 'Kompas', folder: {}, root: {}, parentReference: { id: 'R' } },
            file({ id: 'x', name: 'x.md', parentReference: { id: 'AR' } }),
          ],
          '@odata.deltaLink': 'https://graph.microsoft.com/d',
        }),
      );
      const g = createHttpGraphClient(async () => 't');
      expect((await g.delta(null)).items.map((i) => i.path)).toEqual(['x.md']);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('decodes URL-encoded parentReference.path', async () => {
      fetchMock.mockResolvedValueOnce(
        res(200, item({ parentReference: { path: '/drive/special/approot:/my%20notes' } })),
      );
      const g = createHttpGraphClient(async () => 't');
      expect((await g.getItem('i1')).path).toBe('my notes/a.md');
    });
  });
});

describe('when OneDrive is busy', () => {
  const busy = (seconds: string | null) => ({ ...res(429), headers: { get: () => seconds } }) as unknown as Response;
  const waits: number[] = [];
  const client = () =>
    createHttpGraphClient(
      async () => 't',
      async (ms) => void waits.push(ms),
    );
  beforeEach(() => void (waits.length = 0));

  it('waits as long as it asks, then tries once more', async () => {
    fetchMock.mockResolvedValueOnce(busy('7')).mockResolvedValueOnce(res(200, item()));
    expect((await client().getItem('i1')).path).toBe('notes/a.md');
    expect(waits).toEqual([7000]);
  });

  it('gives up when it is still busy, or asks for more than a minute', async () => {
    fetchMock.mockResolvedValue(busy(null));
    await expect(client().getItem('i1')).rejects.toThrow('429');
    expect(waits).toEqual([5000]);
    fetchMock.mockResolvedValue(busy('300'));
    await expect(client().getItem('i1')).rejects.toThrow('429');
    expect(waits).toEqual([5000]);
  });
});
