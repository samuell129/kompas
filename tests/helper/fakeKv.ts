import type { Kv } from '../../helper/src/env';

export function fakeKv(): Kv & { data: Map<string, string>; ttl: Map<string, number> } {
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
    async list({ prefix }) {
      return { keys: [...data.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) };
    },
  };
}

/** A valid TOKEN_KEY for tests: 32 bytes, base64. */
export const TEST_TOKEN_KEY = btoa(String.fromCharCode(...new Uint8Array(32).fill(7)));
