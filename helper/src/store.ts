import type { Kv } from './env';

export type Member = { name: string; addedAt: number };

export function normalizeDrive(id: string): string {
  return id.trim().toLowerCase();
}

function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const s = atob(text);
  const out = new Uint8Array(new ArrayBuffer(s.length));
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function createStore(kv: Kv, tokenKey: string) {
  let keyPromise: Promise<CryptoKey> | undefined;
  const aesKey = () => (keyPromise ??= crypto.subtle.importKey('raw', fromBase64(tokenKey), 'AES-GCM', false, ['encrypt', 'decrypt']));

  async function encrypt(plain: string): Promise<string> {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(), new TextEncoder().encode(plain)));
    const out = new Uint8Array(iv.length + cipher.length);
    out.set(iv);
    out.set(cipher, iv.length);
    return toBase64(out);
  }

  async function decrypt(stored: string): Promise<string | null> {
    try {
      const bytes = fromBase64(stored);
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, await aesKey(), bytes.slice(12));
      return new TextDecoder().decode(plain);
    } catch {
      return null;
    }
  }

  function parseMember(raw: string | null): Member | null {
    if (!raw) return null;
    try {
      const v = JSON.parse(raw);
      return typeof v?.name === 'string' && typeof v?.addedAt === 'number' ? { name: v.name, addedAt: v.addedAt } : null;
    } catch {
      return null;
    }
  }

  /** A stored approval, or why there is none: 'missing' (maybe only a stale KV read) or 'unreadable'. */
  async function googleTokenState(drive: string): Promise<{ token: string } | 'missing' | 'unreadable'> {
    const stored = await kv.get(`google:${normalizeDrive(drive)}`);
    if (!stored) return 'missing';
    const token = await decrypt(stored);
    return token === null ? 'unreadable' : { token };
  }

  return {
    async member(drive: string): Promise<Member | null> {
      return parseMember(await kv.get(`member:${normalizeDrive(drive)}`));
    },
    async members(): Promise<(Member & { driveId: string })[]> {
      const out: (Member & { driveId: string })[] = [];
      let cursor: string | undefined;
      do {
        // KV lists at most 1000 keys a page
        const page = await kv.list({ prefix: 'member:', cursor });
        for (const { name } of page.keys) {
          const m = parseMember(await kv.get(name));
          if (m) out.push({ driveId: name.slice('member:'.length), ...m });
        }
        cursor = page.list_complete === false ? page.cursor : undefined;
      } while (cursor);
      return out;
    },
    async addMember(drive: string, name: string, now: number): Promise<void> {
      await kv.put(`member:${normalizeDrive(drive)}`, JSON.stringify({ name, addedAt: now }));
    },
    async removeMember(drive: string): Promise<void> {
      await kv.delete(`member:${normalizeDrive(drive)}`);
    },
    googleTokenState,
    async googleToken(drive: string): Promise<string | null> {
      const state = await googleTokenState(drive);
      return typeof state === 'object' ? state.token : null;
    },
    async setGoogleToken(drive: string, token: string): Promise<void> {
      await kv.put(`google:${normalizeDrive(drive)}`, await encrypt(token));
    },
    async deleteGoogleToken(drive: string): Promise<void> {
      await kv.delete(`google:${normalizeDrive(drive)}`);
    },
    /** `origin` is the Kompas page that started Connect, so the Done page can link back to it. */
    async putConnect(state: string, drive: string, origin?: string): Promise<void> {
      await kv.put(`connect:${state}`, JSON.stringify({ driveId: normalizeDrive(drive), origin }), { expirationTtl: 600 });
    },
    async takeConnect(state: string): Promise<{ drive: string; origin: string | null } | null> {
      const raw = await kv.get(`connect:${state}`);
      if (!raw) return null;
      await kv.delete(`connect:${state}`);
      try {
        const v = JSON.parse(raw);
        if (typeof v?.driveId !== 'string') return null;
        return { drive: v.driveId, origin: typeof v.origin === 'string' ? v.origin : null };
      } catch {
        return null;
      }
    },
  };
}
