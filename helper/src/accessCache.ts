// Google access tokens per OneDrive id, so one person's token is never used for another. Shared by the routes of
// one helper so that Disconnect and removing a member forget the person's access token at once.
import { normalizeDrive } from './store';

export function createAccessCache() {
  const cached = new Map<string, { token: string; until: number }>();
  return {
    /** The access token while it is still good at `now`; null otherwise. */
    get(drive: string, now: number): string | null {
      const hit = cached.get(normalizeDrive(drive));
      return hit && hit.until > now ? hit.token : null;
    },
    set(drive: string, token: string, until: number): void {
      cached.set(normalizeDrive(drive), { token, until });
    },
    forget(drive: string): void {
      cached.delete(normalizeDrive(drive));
    },
  };
}

export type AccessCache = ReturnType<typeof createAccessCache>;
