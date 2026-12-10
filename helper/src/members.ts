// Who may use the helper: the owner and the friends the owner invited. Kompas sends its Microsoft access
// token; Microsoft Graph tells which OneDrive the token opens. That drive is the owner's (OWNER_DRIVE_ID)
// or a member's (a `member:<drive>` key in KV, read on every request so removing a member works at once).
import type { Env } from './env';
import { createStore, normalizeDrive } from './store';

export type Role = 'owner' | 'member' | 'not-member';
export type MemberResult = { role: Role; driveId: string } | 'bad-token' | 'graph-down' | 'not-set-up';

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
  return async (token: string, env: Env): Promise<MemberResult> => {
    if (!env.OWNER_DRIVE_ID || !env.KOMPAS || !env.TOKEN_KEY || !validKey(env.TOKEN_KEY)) return 'not-set-up';
    let hit = seen.get(token);
    if (!hit || hit.until <= now()) {
      const drive = await driveOf(fetchFn, token);
      if (drive === 'graph-down') return 'graph-down';
      if (!drive) return 'bad-token';
      if (seen.size > 100) seen.clear();
      hit = { drive: normalizeDrive(drive), until: now() + REMEMBER_MS };
      seen.set(token, hit);
    }
    const driveId = hit.drive;
    if (driveId === normalizeDrive(env.OWNER_DRIVE_ID)) return { role: 'owner', driveId };
    const found = await createStore(env.KOMPAS, env.TOKEN_KEY).member(driveId);
    return { role: found ? 'member' : 'not-member', driveId };
  };
}
