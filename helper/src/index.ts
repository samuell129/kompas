// Kompas's calendar helper (spec section 6): a Cloudflare Worker that only the owner can use. It reads
// and edits Google Calendar for Kompas and fetches the verse of the day.
import type { Env } from './env';
import { cors, json, type Ctx } from './http';
import { createGoogleRoute } from './google';
import { oauthRoute } from './oauth';
import { createOwnerCheck, driveOf } from './owner';
import { icalRoute } from './ical';
import { verseRoute } from './verse';

export type { Env } from './env';
export { ALLOWED_ORIGINS, json } from './http';

/** A route answers its request, or null when the path is not its own. */
export type Route = (ctx: Ctx, env: Env) => Promise<Response | null>;

export function createHandler(deps: { fetch?: typeof fetch; now?: () => number; routes?: Route[] } = {}) {
  const fetchFn = deps.fetch ?? ((input, init) => fetch(input, init));
  const now = deps.now ?? Date.now;
  const isOwner = createOwnerCheck(fetchFn, now);
  const routes = deps.routes ?? [];

  return async (req: Request, env: Env): Promise<Response> => {
    const origin = req.headers.get('Origin');
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
    const ctx: Ctx = { req, url, origin, fetch: fetchFn, now };

    try {
      // The one-time Google approval has no Kompas token (the owner opens it in a browser).
      const setup = await oauthRoute(req, env, fetchFn);
      if (setup) return setup;

      const token = /^Bearer (.+)$/.exec(req.headers.get('Authorization') ?? '')?.[1];
      if (!token) return json({ error: 'no-token' }, 401, origin);

      // Setup aid: before OWNER_DRIVE_ID is set, a signed-in Kompas can read its own drive id.
      if (url.pathname === '/whoami') {
        if (env.OWNER_DRIVE_ID) return json({ error: 'not-found' }, 404, origin);
        const driveId = await driveOf(fetchFn, token);
        if (driveId === 'graph-down') return json({ error: 'graph' }, 502, origin);
        return driveId ? json({ driveId }, 200, origin) : json({ error: 'bad-token' }, 401, origin);
      }

      const who = await isOwner(token, env);
      if (who === 'bad-token') return json({ error: 'bad-token' }, 401, origin);
      if (who === 'graph-down') return json({ error: 'graph' }, 502, origin); // Microsoft's trouble, not the owner's
      if (who !== 'owner') return json({ error: who }, 403, origin);

      for (const route of routes) {
        const res = await route(ctx, env);
        if (res) return res;
      }
      return json({ error: 'not-found' }, 404, origin);
    } catch (e) {
      return json({ error: 'failed', message: e instanceof Error ? e.message : String(e) }, 500, origin);
    }
  };
}

const handle = createHandler({ routes: [createGoogleRoute(), verseRoute, icalRoute] });
export default { fetch: (req: Request, env: Env) => handle(req, env) };
