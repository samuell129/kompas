// A fake fetch for helper tests: answers by URL (and method) and records every request.
export type Reply = { status?: number; body?: unknown; headers?: Record<string, string> };
export type Route = (url: string, init: RequestInit & { body?: string }) => Reply | undefined;

export function fakeFetch(...routes: Route[]) {
  const calls: { url: string; method: string; body?: string; headers: Record<string, string> }[] = [];
  const fn = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input);
    const method = (init.method ?? 'GET').toUpperCase();
    const headers = Object.fromEntries(new Headers(init.headers).entries());
    calls.push({ url, method, body: init.body as string | undefined, headers });
    for (const r of routes) {
      const reply = r(url, { ...init, method, body: init.body as string | undefined });
      if (reply) {
        const status = reply.status ?? 200;
        const text = typeof reply.body === 'string' ? reply.body : JSON.stringify(reply.body ?? {});
        return new Response(status === 204 || (status >= 300 && status < 400) ? null : text, { status, headers: reply.headers });
      }
    }
    return new Response('{"error":"no route in fake"}', { status: 599 });
  }) as typeof fetch;
  return Object.assign(fn, { calls });
}

export const APPROOT = 'https://graph.microsoft.com/v1.0/me/drive/special/approot';

/** Graph answers the app folder for token "good-<driveId>", 503 for "graph-down"; anything else is a bad token. */
export const graph: Route = (url, init) => {
  if (!url.startsWith(APPROOT)) return undefined;
  const auth = new Headers(init.headers).get('Authorization') ?? '';
  if (auth === 'Bearer graph-down') return { status: 503, body: {} };
  const m = /^Bearer good-(.+)$/.exec(auth);
  return m ? { body: { parentReference: { driveId: m[1] } } } : { status: 401, body: { error: { code: 'InvalidAuthenticationToken' } } };
};
