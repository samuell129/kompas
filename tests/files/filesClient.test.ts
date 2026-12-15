import { createFilesClient, CHUNK } from '../../src/files/filesClient';

const APP = 'https://graph.microsoft.com/v1.0/me/drive/special/approot';
type Call = { url: string; init: RequestInit };

function fakeFetch(answer: (c: Call) => { status: number; body?: unknown }) {
  const calls: Call[] = [];
  globalThis.fetch = jest.fn(async (url: string, init: RequestInit = {}) => {
    const c = { url, init };
    calls.push(c);
    const a = answer(c);
    return { ok: a.status < 300, status: a.status, json: async () => a.body, text: async () => JSON.stringify(a.body ?? '') } as Response;
  }) as unknown as typeof fetch;
  return calls;
}

const blob = (size: number, name: string) => Object.assign(new Blob([new Uint8Array(size)]), { name });

test('a small file goes up in one PUT that lets OneDrive rename a taken name', async () => {
  const calls = fakeFetch(() => ({ status: 201, body: { name: 'invoice (2).pdf', size: 10 } }));
  const c = createFilesClient(async () => 'tok');
  const got = await c.upload('files/tasks/T1', blob(10, 'invoice.pdf'));
  expect(calls[0].url).toBe(`${APP}:/files/tasks/T1/invoice.pdf:/content?@microsoft.graph.conflictBehavior=rename`);
  expect(calls[0].init.method).toBe('PUT');
  expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
  expect(got).toEqual({ name: 'invoice (2).pdf', path: 'files/tasks/T1/invoice (2).pdf', size: 10 });
});

test('a big file goes up in 5 MB pieces through an upload session, without the token', async () => {
  const size = CHUNK * 2 + 100;
  const calls = fakeFetch((c) =>
    c.url.endsWith('createUploadSession')
      ? { status: 200, body: { uploadUrl: 'https://up.example/s1' } }
      : c.init.headers && (c.init.headers as Record<string, string>)['Content-Range']?.endsWith(`${size - 1}/${size}`)
        ? { status: 201, body: { name: 'scan.pdf', size } }
        : { status: 202, body: {} },
  );
  const progress: number[] = [];
  const got = await createFilesClient(async () => 'tok').upload('files/projects/P1', blob(size, 'scan.pdf'), (f) => progress.push(f));
  expect(calls[0].url).toBe(`${APP}:/files/projects/P1/scan.pdf:/createUploadSession`);
  const pieces = calls.slice(1);
  expect(pieces.map((p) => (p.init.headers as Record<string, string>)['Content-Range'])).toEqual([
    `bytes 0-${CHUNK - 1}/${size}`,
    `bytes ${CHUNK}-${CHUNK * 2 - 1}/${size}`,
    `bytes ${CHUNK * 2}-${size - 1}/${size}`,
  ]);
  pieces.forEach((p) => expect((p.init.headers as Record<string, string>).Authorization).toBeUndefined());
  expect(progress[progress.length - 1]).toBe(1);
  expect(got.path).toBe('files/projects/P1/scan.pdf');
});

test('over 250 MB is refused before anything is sent', async () => {
  const calls = fakeFetch(() => ({ status: 200 }));
  const big = { name: 'huge.mov', size: 251 * 1024 * 1024 } as unknown as Blob & { name: string };
  await expect(createFilesClient(async () => 'tok').upload('files/tasks/T1', big)).rejects.toThrow('bigger than 250 MB');
  expect(calls).toHaveLength(0);
});

test('removing a file or folder that is already gone is fine', async () => {
  const calls = fakeFetch(() => ({ status: 404 }));
  await createFilesClient(async () => 'tok').remove('files/tasks/T1');
  expect(calls[0].init.method).toBe('DELETE');
  expect(calls[0].url).toBe(`${APP}:/files/tasks/T1`);
});

test('the OneDrive page and thumbnail of a file', async () => {
  fakeFetch((c) =>
    c.url.includes('thumbnails')
      ? { status: 200, body: { value: [{ small: { url: 'https://thumb/1' } }] } }
      : { status: 200, body: { webUrl: 'https://onedrive.live.com/x', '@microsoft.graph.downloadUrl': 'https://dl/1' } },
  );
  const c = createFilesClient(async () => 'tok');
  expect(await c.webUrl('files/tasks/T1/a.heic')).toBe('https://onedrive.live.com/x');
  expect(await c.thumbnail('files/tasks/T1/a.heic')).toBe('https://thumb/1');
});
