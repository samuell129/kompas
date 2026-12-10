import type { AccessCache } from './accessCache';
import type { createStore } from './store';

export const ALLOWED_ORIGINS = ['https://samuell129.github.io', 'http://localhost:8081'];

/** CORS headers for an allowed origin; none for any other. */
export function cors(origin: string | null): Record<string, string> {
  if (!origin || !ALLOWED_ORIGINS.includes(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    Vary: 'Origin',
  };
}

export function json(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...cors(origin) } });
}

/** A request that reached a route: the owner or a member is checked by then. */
export interface Ctx {
  req: Request;
  url: URL;
  origin: string | null;
  fetch: typeof fetch;
  now: () => number;
  driveId: string;
  role: 'owner' | 'member';
  store: ReturnType<typeof createStore>;
  /** Google access tokens per drive, shared by all routes of this helper. */
  access: AccessCache;
}
