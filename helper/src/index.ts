// Kompas's calendar helper (spec section 6): a Cloudflare Worker that the owner and invited friends can use. It reads
// and edits Google Calendar for Kompas and fetches the verse of the day.
import { createAccessCache } from './accessCache';
import type { Env } from './env';
import { cors, json, type Ctx } from './http';
import { createGoogleRoute } from './google';
import { createConnectRoute, oauthRoute } from './oauth';
import { createMembersRoute } from './membersRoute';
import { createMemberCheck } from './members';
import { icalRoute } from './ical';
import { pricesRoute } from './prices';
import { remindersRoute } from './reminders';
import { verseRoute } from './verse';

export type { Env } from './env';
export { ALLOWED_ORIGINS, json } from './http';
export { Reminders } from './reminders';

/** A route answers its request, or null when the path is not its own. */
export type Route = (ctx: Ctx, env: Env) => Promise<Response | null>;

export function createHandler(deps: { fetch?: typeof fetch; now?: () => number; routes?: Route[] } = {}) {
  const fetchFn = deps.fetch ?? ((input, init) => fetch(input, init));
  const now = deps.now ?? Date.now;
  const checkMember = createMemberCheck(fetchFn, now);
  const routes = deps.routes ?? [];
  const access = createAccessCache();

  return async (req: Request, env: Env): Promise<Response> => {
    const origin = req.headers.get('Origin');
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });

    try {
      // Google sends the browser back here after a person approves; there is no Kompas token on that request.
      const setup = await oauthRoute(req, env, fetchFn);
      if (setup) return setup;

      const token = /^Bearer (.+)$/.exec(req.headers.get('Authorization') ?? '')?.[1];
      if (!token) return json({ error: 'no-token' }, 401, origin);

      // Any good Microsoft token learns its own drive id and role; the owner needs it to finish setup.
      if (url.pathname === '/whoami') {
        const who = await checkMember(token, env);
        if (who === 'bad-token') return json({ error: 'bad-token' }, 401, origin);
        if (who === 'graph-down') return json({ error: 'graph' }, 502, origin);
        if (who !== 'not-set-up') return json({ driveId: who.driveId, role: who.role, setUp: true }, 200, origin);
        // Not set up (or a secret is malformed): the owner still needs their drive id to finish setup.
        const driveId = await checkMember.drive(token);
        if (driveId === 'graph-down') return json({ error: 'graph' }, 502, origin);
        return driveId ? json({ driveId, role: 'not-member', setUp: false }, 200, origin) : json({ error: 'bad-token' }, 401, origin);
      }

      const who = await checkMember(token, env);
      if (who === 'bad-token') return json({ error: 'bad-token' }, 401, origin);
      if (who === 'graph-down') return json({ error: 'graph' }, 502, origin); // Microsoft's trouble, not the caller's
      if (who === 'not-set-up') return json({ error: 'not-set-up' }, 403, origin);
      if (who.role === 'not-member') return json({ error: 'not-member' }, 403, origin);
      const ctx: Ctx = {
        req,
        url,
        origin,
        fetch: fetchFn,
        now,
        driveId: who.driveId,
        role: who.role,
        store: who.store,
        access,
      };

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

const handle = createHandler({
  routes: [createConnectRoute(), createMembersRoute(), createGoogleRoute(), verseRoute, icalRoute, pricesRoute, remindersRoute],
});
export default { fetch: (req: Request, env: Env) => handle(req, env) };
