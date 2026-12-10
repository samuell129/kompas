// Who may use the helper: the owner and the friends the owner invited. Kompas sends its Microsoft access
// token; Microsoft Graph tells which OneDrive the token opens. That drive is the owner's (OWNER_DRIVE_ID)
// or a member's (a `member:<drive>` key in KV, read on every request so removing a member works at once).
import type { Env } from './env';
import { createStore, normalizeDrive } from './store';

export type Role = 'owner' | 'member' | 'not-member';
export type Store = ReturnType<typeof createStore>;
export type MemberResult = { role: Role; driveId: string; store: Store } | 'bad-token' | 'graph-down' | 'not-set-up';

const APPROOT = 'https://graph.microsoft.com/v1.0/me/drive/special/approot';
const REMEMBER_MS = 10 * 60_000;

/** The drive a Microsoft token opens; null when Microsoft refuses the token; 'graph-down' when Graph itself fails. */
export async function driveOf(fetchFn: typeof fetch, token: string): Promise<string | null | 'graph-down'> {
  let res: Response;
  try {
    res = await fetchFn(APPROOT, { headers: { Authorization: `Bearer ${token}` } });
  } catch {
    return 'graph-down';
  }
  if (res.status === 401 || res.status === 403) return null;
  if (!res.ok) return 'graph-down'; // 429, 5xx: not the token's fault
  const body = (await res.json()) as { parentReference?: { driveId?: string } };
  return body.parentReference?.driveId ?? null;
}

/** TOKEN_KEY must be base64 for exactly 32 bytes; anything else is a misconfigured secret. */
function validKey(key: string): boolean {
  try {
    return atob(key).length === 32;
  } catch {
    return false;
  }
}

export function createMemberCheck(fetchFn: typeof fetch, now: () => number) {
  // token -> drive id, kept 10 minutes so Graph is not asked on every request (membership is never cached)
  const seen = new Map<string, { drive: string; until: number }>();

  /** The (normalized) drive a token opens, remembered for 10 minutes; null for a bad token. */
  async function drive(token: string): Promise<string | null | 'graph-down'> {
    const hit = seen.get(token);
    if (hit && hit.until > now()) return hit.drive;
    const found = await driveOf(fetchFn, token);
    if (found === 'graph-down' || !found) return found;
    if (seen.size > 100) seen.clear();
    seen.set(token, { drive: normalizeDrive(found), until: now() + REMEMBER_MS });
    return normalizeDrive(found);
  }

  const check = async (token: string, env: Env): Promise<MemberResult> => {
    if (!env.OWNER_DRIVE_ID || !env.KOMPAS || !env.TOKEN_KEY || !validKey(env.TOKEN_KEY)) return 'not-set-up';
    const driveId = await drive(token);
    if (driveId === 'graph-down') return 'graph-down';
    if (!driveId) return 'bad-token';
    const store = createStore(env.KOMPAS, env.TOKEN_KEY);
    if (driveId === normalizeDrive(env.OWNER_DRIVE_ID)) return { role: 'owner', driveId, store };
    const found = await store.member(driveId);
    return { role: found ? 'member' : 'not-member', driveId, store };
  };
  return Object.assign(check, { drive });
}
