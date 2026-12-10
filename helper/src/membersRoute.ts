// The owner's invite list: GET /members, PUT /members/<drive id> { name }, DELETE /members/<drive id>.
import type { Env } from './env';
import { cors, json, type Ctx } from './http';
import { revokeGoogle } from './oauth';
import { normalizeDrive } from './store';

const MAX_NAME = 60;

export function createMembersRoute() {
  return async (ctx: Ctx, env: Env): Promise<Response | null> => {
    const { url, origin, store, req } = ctx;
    const single = url.pathname.startsWith('/members/');
    if (url.pathname !== '/members' && !single) return null;
    if (ctx.role !== 'owner') return json({ error: 'owner-only' }, 403, origin);

    if (!single) {
      if (req.method !== 'GET') return json({ error: 'method' }, 405, origin);
      const ownerId = normalizeDrive(env.OWNER_DRIVE_ID ?? ctx.driveId);
      const others = (await store.members()).filter((m) => m.driveId !== ownerId).sort((a, b) => a.addedAt - b.addedAt);
      const rows = [{ driveId: ownerId, name: 'You', addedAt: 0, owner: true }, ...others.map((m) => ({ ...m, owner: false }))];
      const members = await Promise.all(rows.map(async (r) => ({ ...r, googleConnected: (await store.googleToken(r.driveId)) !== null })));
      return json({ members }, 200, origin);
    }

    if (req.method !== 'PUT' && req.method !== 'DELETE') return json({ error: 'method' }, 405, origin);
    let raw = url.pathname.slice('/members/'.length);
    try {
      raw = decodeURIComponent(raw);
    } catch {
      return json({ error: 'bad-member' }, 400, origin);
    }
    const id = normalizeDrive(raw);
    if (!id) return json({ error: 'bad-member' }, 400, origin);
    if (id === normalizeDrive(env.OWNER_DRIVE_ID ?? ctx.driveId)) return json({ error: 'owner' }, 400, origin);

    if (req.method === 'PUT') {
      const body = (await req.json().catch(() => null)) as { name?: unknown } | null;
      const name = typeof body?.name === 'string' ? body.name.trim() : '';
      if (!name || name.length > MAX_NAME) return json({ error: 'bad-member' }, 400, origin);
      const existing = await store.member(id); // a rename keeps when they were added
      await store.addMember(id, name, existing?.addedAt ?? ctx.now());
    } else {
      const refresh = await store.googleToken(id);
      if (refresh) await revokeGoogle(ctx.fetch, refresh);
      await store.deleteGoogleToken(id);
      ctx.access.forget(id);
      await store.removeMember(id);
    }
    return new Response(null, { status: 204, headers: cors(origin) });
  };
}
