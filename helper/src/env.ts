/** The slice of a Cloudflare KV namespace the helper uses. */
export interface Kv {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
  list(opts: { prefix: string }): Promise<{ keys: { name: string }[] }>;
}

/** The helper's secrets, set by the owner with `npx wrangler@4 secret put <NAME>`. */
export interface Env {
  OWNER_DRIVE_ID?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REFRESH_TOKEN?: string;
  KOMPAS?: Kv;
  TOKEN_KEY?: string;
}
