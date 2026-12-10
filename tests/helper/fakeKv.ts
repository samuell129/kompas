import type { Kv } from '../../helper/src/env';

/** `pageSize` makes list() answer in pages, like Cloudflare KV does at 1000 keys. */
export function fakeKv(opts: { pageSize?: number } = {}): Kv & { data: Map<string, string>; ttl: Map<string, number> } {
  const data = new Map<string, string>();
  const ttl = new Map<string, number>();
  return {
    data,
    ttl,
    async get(key) {
      return data.get(key) ?? null;
    },
    async put(key, value, opts) {
      data.set(key, value);
      if (opts?.expirationTtl !== undefined) ttl.set(key, opts.expirationTtl);
      else ttl.delete(key);
    },
    async delete(key) {
      data.delete(key);
      ttl.delete(key);
    },
    async list({ prefix, cursor }) {
      const all = [...data.keys()].filter((k) => k.startsWith(prefix)).sort();
      const start = cursor ? Number(cursor) : 0;
      const end = opts.pageSize ? start + opts.pageSize : all.length;
      const done = end >= all.length;
      return { keys: all.slice(start, end).map((name) => ({ name })), list_complete: done, ...(done ? {} : { cursor: String(end) }) };
    },
  };
}

/** A valid TOKEN_KEY for tests: 32 bytes, base64. */
export const TEST_TOKEN_KEY = btoa(String.fromCharCode(...new Uint8Array(32).fill(7)));
