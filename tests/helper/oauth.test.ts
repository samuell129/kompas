/** @jest-environment node */
import { createHandler } from '../../helper/src/index';
import { fakeFetch, graph } from './fakeFetch';

const BASE = 'https://kompas-helper.example.workers.dev';
const SETUP = { GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'secret' };

test('start redirects to Google with both scopes, offline access and consent', async () => {
  const handler = createHandler({ fetch: fakeFetch(graph), now: () => 0 });
  const res = await handler(new Request(BASE + '/oauth/start'), SETUP);
  expect(res.status).toBe(302);
  const to = new URL(res.headers.get('Location')!);
  expect(to.origin + to.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
  expect(to.searchParams.get('client_id')).toBe('cid');
  expect(to.searchParams.get('redirect_uri')).toBe(BASE + '/oauth/callback');
  expect(to.searchParams.get('response_type')).toBe('code');
  expect(to.searchParams.get('access_type')).toBe('offline');
  expect(to.searchParams.get('prompt')).toBe('consent');
  expect(to.searchParams.get('scope')).toBe(
    'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  );
});

test('callback exchanges the code and shows the refresh token once, with the wrangler command', async () => {
  const f = fakeFetch(graph, (url) =>
    url === 'https://oauth2.googleapis.com/token' ? { body: { refresh_token: '1//abc<x>', access_token: 'AT' } } : undefined,
  );
  const handler = createHandler({ fetch: f, now: () => 0 });
  const res = await handler(new Request(BASE + '/oauth/callback?code=CODE'), SETUP);
  expect(res.status).toBe(200);
  expect(res.headers.get('Content-Type')).toContain('text/html');
  const html = await res.text();
  expect(html).toContain('npx wrangler@4 secret put GOOGLE_REFRESH_TOKEN');
  expect(html).toContain('1//abc&lt;x&gt;');
  const form = new URLSearchParams(f.calls.find((c) => c.url.includes('oauth2'))!.body);
  expect(form.get('grant_type')).toBe('authorization_code');
  expect(form.get('code')).toBe('CODE');
  expect(form.get('redirect_uri')).toBe(BASE + '/oauth/callback');
});

test('both answer 404 once GOOGLE_REFRESH_TOKEN is set', async () => {
  const handler = createHandler({ fetch: fakeFetch(graph), now: () => 0 });
  const env = { ...SETUP, GOOGLE_REFRESH_TOKEN: 'set' };
  expect((await handler(new Request(BASE + '/oauth/start'), env)).status).toBe(404);
  expect((await handler(new Request(BASE + '/oauth/callback?code=x'), env)).status).toBe(404);
});
