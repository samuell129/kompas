// Reminders (docs/superpowers/specs/2026-12-31-reminders-design.md): one Durable Object per person keeps when to send
// and a message Kompas has already locked for one device. It wakes at the next time, sends, and forgets.
import type { Env } from './env';
import { cors, json, type Ctx } from './http';
import { isPushAddress, newIdentity, sendPush, type PushIdentity } from './push';

interface Item {
  id: string;
  /** When to send, in ms. */
  at: number;
  to: string;
  body: string;
  tries: number;
  test?: true;
}
/** The slice of Cloudflare's Durable Object storage used here. */
interface State {
  storage: {
    get<T>(key: string): Promise<T | undefined>;
    put(key: string, value: unknown): Promise<void>;
    setAlarm(at: number): Promise<void>;
    deleteAlarm(): Promise<void>;
  };
}

const MAX_ITEMS = 300;
/** A push message is at most 4096 bytes. */
const MAX_BODY = Math.ceil((4096 * 4) / 3);
const TEST_DELAY = 10_000;
const AGAIN_IN = 60_000;
const MAX_TRIES = 5;
/** Cloudflare lets one wake-up make 50 requests. */
const AT_ONCE = 40;

type Wanted = Pick<Item, 'at' | 'to' | 'body'>;
const readable = (v: Partial<Wanted> | null): v is Omit<Wanted, 'at'> =>
  isPushAddress(v?.to) && typeof v?.body === 'string' && v.body.length <= MAX_BODY && /^[\w-]+$/.test(v.body);
const stored = (w: Wanted): Item => ({ id: crypto.randomUUID(), at: w.at, to: w.to, body: w.body, tries: 0 });

export class Reminders {
  private readonly fetchFn: typeof fetch;
  private readonly now: () => number;

  constructor(
    private readonly state: State,
    _env: unknown,
    deps: { fetch?: typeof fetch; now?: () => number } = {},
  ) {
    this.fetchFn = deps.fetch ?? ((input, init) => fetch(input, init));
    this.now = deps.now ?? Date.now;
  }

  private items = async () => (await this.state.storage.get<Item[]>('items')) ?? [];

  private async save(items: Item[]): Promise<void> {
    await this.state.storage.put('items', items);
    if (items.length) await this.state.storage.setAlarm(Math.min(...items.map((i) => i.at)));
    else await this.state.storage.deleteAlarm();
  }

  private async identity(): Promise<PushIdentity> {
    const known = await this.state.storage.get<PushIdentity>('identity');
    if (known) return known;
    const made = await newIdentity();
    // Another request may have made one meanwhile: the first one stays.
    const first = await this.state.storage.get<PushIdentity>('identity');
    if (first) return first;
    await this.state.storage.put('identity', made);
    return made;
  }

  async fetch(req: Request): Promise<Response> {
    const test = new URL(req.url).pathname === '/reminders/test';
    if (req.method === 'GET' && !test) {
      const last = (await this.state.storage.get('last')) ?? null;
      return Response.json({ key: (await this.identity()).key, last, waiting: (await this.items()).length });
    }
    let sent: { items?: Partial<Wanted>[] } & Partial<Wanted>;
    try {
      sent = (await req.json()) ?? {};
    } catch {
      return Response.json({ error: 'bad-reminders' }, { status: 400 });
    }
    if (req.method === 'POST' && test && readable(sent)) {
      const item: Item = { ...stored({ ...sent, at: this.now() + TEST_DELAY }), test: true };
      await this.save([...(await this.items()).filter((i) => !i.test), item]);
      return new Response(null, { status: 204 });
    }
    const list = sent.items;
    if (req.method === 'PUT' && !test && Array.isArray(list) && list.length <= MAX_ITEMS) {
      const good = list.filter((i): i is Wanted => readable(i) && Number.isFinite((i as Partial<Wanted>).at));
      if (good.length === list.length) {
        // One that is due this moment, or is being tried again, still goes out.
        const kept = (await this.items()).filter((i) => i.test || i.tries > 0 || i.at <= this.now());
        await this.save([...kept, ...good.map(stored)]);
        return new Response(null, { status: 204 });
      }
    }
    return Response.json({ error: 'bad-reminders' }, { status: 400 });
  }

  /** Cloudflare calls this at the next time. */
  async alarm(): Promise<void> {
    const now = this.now();
    const due = (await this.items()).filter((i) => i.at <= now).slice(0, AT_ONCE);
    const id = await this.identity();
    const again = new Map<string, Item | null>();
    await Promise.all(
      due.map(async (i) => {
        const status = await sendPush(id, i.to, i.body, now, this.fetchFn);
        const trouble = status === 0 || status === 429 || status >= 500;
        again.set(i.id, trouble && i.tries + 1 < MAX_TRIES ? { ...i, tries: i.tries + 1, at: now + AGAIN_IN } : null);
        await this.state.storage.put('last', { at: now, status });
      }),
    );
    // Read again: Kompas may have saved a new list while these were on their way.
    await this.save((await this.items()).flatMap((i) => (again.has(i.id) ? (again.get(i.id) ?? []) : [i])));
  }
}

/** /reminders and /reminders/test, passed on to the caller's own object. */
export async function remindersRoute(ctx: Ctx, env: Env): Promise<Response | null> {
  const { pathname } = ctx.url;
  if (pathname !== '/reminders' && pathname !== '/reminders/test') return null;
  if (!env.REMINDERS) return json({ error: 'not-set-up' }, 403, ctx.origin);
  const mine = env.REMINDERS.get(env.REMINDERS.idFromName(ctx.driveId));
  const { method } = ctx.req;
  const res = await mine.fetch(
    new Request(`https://reminders${pathname}`, { method, body: method === 'GET' ? undefined : await ctx.req.text() }),
  );
  if (res.status === 204) return new Response(null, { status: 204, headers: cors(ctx.origin) });
  return json(await res.json(), res.status, ctx.origin);
}
