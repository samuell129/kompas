// Files on tasks and projects (docs/superpowers/specs/2026-12-15-attachments-design.md): real files in
// the app folder's files/ subfolder. Separate from GraphClient on purpose: note sync only ever sees
// .md files, and nothing here can touch it.
import { Unauthorized } from '../auth/types';
import { Offline } from '../graph/GraphClient';

const APPROOT = 'https://graph.microsoft.com/v1.0/me/drive/special/approot';
/** Upload-session piece: a multiple of 320 KiB, as OneDrive asks. */
export const CHUNK = 16 * 327_680; // 5 MiB
const ONE_PUT = 4 * 1024 * 1024;
export const MAX_SIZE = 250 * 1024 * 1024;

export type NamedBlob = Blob & { name: string };
export interface Uploaded {
  name: string;
  path: string;
  size: number;
}

export interface FilesClient {
  upload(folder: string, file: NamedBlob, onProgress?: (fraction: number) => void): Promise<Uploaded>;
  /** The file's bytes (through OneDrive's pre-signed download link). */
  fetchBlob(path: string): Promise<Blob>;
  /** The file's page in OneDrive's web viewer. */
  webUrl(path: string): Promise<string>;
  /** A small picture of the file, or null when OneDrive has none. */
  thumbnail(path: string): Promise<string | null>;
  /** A large picture of the file made by OneDrive (a JPEG, so it shows HEIC on the PC too), or null. */
  preview(path: string): Promise<string | null>;
  /** Deletes a file or a folder (to the OneDrive recycle bin); already gone is fine. */
  remove(path: string): Promise<void>;
}

const enc = (path: string) => path.split('/').map(encodeURIComponent).join('/');

export function createFilesClient(getToken: (force?: boolean) => Promise<string>): FilesClient {
  async function send(url: string, init: RequestInit = {}, auth = true): Promise<Response> {
    let token = auth ? await getToken() : '';
    for (let attempt = 0; ; attempt++) {
      let res: Response;
      try {
        res = await fetch(url, auth ? { ...init, headers: { ...(init.headers as object), Authorization: `Bearer ${token}` } } : init);
      } catch (e) {
        if (e instanceof TypeError) throw new Offline(e.message);
        throw e;
      }
      if (auth && res.status === 401) {
        if (attempt > 0) throw new Unauthorized();
        token = await getToken(true);
        continue;
      }
      return res;
    }
  }
  async function ok(res: Response): Promise<any> {
    if (!res.ok) throw new Error(`OneDrive said ${res.status}: ${await res.text().catch(() => '')}`);
    return res.json();
  }
  const item = async (path: string) => ok(await send(`${APPROOT}:/${enc(path)}`));

  return {
    async upload(folder, file, onProgress) {
      if (file.size > MAX_SIZE) throw new Error(`${file.name} is bigger than 250 MB.`);
      const target = `${APPROOT}:/${enc(`${folder}/${file.name}`)}`;
      let done: { name: string; size: number };
      if (file.size <= ONE_PUT) {
        onProgress?.(0);
        done = await ok(
          await send(`${target}:/content?@microsoft.graph.conflictBehavior=rename`, {
            method: 'PUT',
            headers: { 'Content-Type': file.type || 'application/octet-stream' },
            body: file,
          }),
        );
      } else {
        const session = await ok(
          await send(`${target}:/createUploadSession`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ item: { '@microsoft.graph.conflictBehavior': 'rename' } }),
          }),
        );
        let last: any = null;
        for (let at = 0; at < file.size; at += CHUNK) {
          const end = Math.min(at + CHUNK, file.size);
          onProgress?.(at / file.size);
          // The upload URL is pre-signed: it must not get the token.
          last = await ok(
            await send(
              session.uploadUrl,
              { method: 'PUT', headers: { 'Content-Range': `bytes ${at}-${end - 1}/${file.size}` }, body: file.slice(at, end) },
              false,
            ),
          );
        }
        done = last;
      }
      onProgress?.(1);
      return { name: done.name, path: `${folder}/${done.name}`, size: done.size ?? file.size };
    },

    async fetchBlob(path) {
      const url: string | undefined = (await item(path))['@microsoft.graph.downloadUrl'];
      if (!url) throw new Error('OneDrive gave no download link for this file.');
      const res = await send(url, {}, false);
      if (!res.ok) throw new Error(`Download failed: ${res.status}`);
      return res.blob();
    },

    async webUrl(path) {
      return (await item(path)).webUrl;
    },

    async thumbnail(path) {
      const res = await send(`${APPROOT}:/${enc(path)}:/thumbnails`);
      if (!res.ok) return null;
      return (await res.json())?.value?.[0]?.small?.url ?? null;
    },

    async preview(path) {
      const res = await send(`${APPROOT}:/${enc(path)}:/thumbnails?select=c1600x1600`);
      if (!res.ok) return null;
      return (await res.json())?.value?.[0]?.c1600x1600?.url ?? null;
    },

    async remove(path) {
      const res = await send(`${APPROOT}:/${enc(path)}`, { method: 'DELETE' });
      if (!res.ok && res.status !== 404) throw new Error(`OneDrive said ${res.status}`);
    },
  };
}
