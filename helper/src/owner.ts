// Only the owner may use the helper. Kompas sends its Microsoft access token; Microsoft Graph tells
// which OneDrive the token opens, and that drive must be the one set as OWNER_DRIVE_ID.
import type { Env } from './env';

export type OwnerResult = 'owner' | 'not-owner' | 'bad-token' | 'graph-down' | 'not-set-up';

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

export function createOwnerCheck(fetchFn: typeof fetch, now: () => number) {
  // token -> drive id, kept 10 minutes so Graph is not asked on every request
  const seen = new Map<string, { drive: string; until: number }>();
  return async (token: string, env: Env): Promise<OwnerResult> => {
    if (!env.OWNER_DRIVE_ID) return 'not-set-up';
    let hit = seen.get(token);
    if (!hit || hit.until <= now()) {
      const drive = await driveOf(fetchFn, token);
      if (drive === 'graph-down') return 'graph-down';
      if (!drive) return 'bad-token';
      if (seen.size > 100) seen.clear();
      hit = { drive, until: now() + REMEMBER_MS };
      seen.set(token, hit);
    }
    return hit.drive === env.OWNER_DRIVE_ID ? 'owner' : 'not-owner';
  };
}
