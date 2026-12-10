# Kompas for friends Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The calendar helper serves the owner and the friends the owner invites, each with their own Google Calendar connected from Settings.

**Architecture:** The helper (Cloudflare Worker, `helper/`) gets a KV namespace `KOMPAS` holding the invite list, each member's
AES-GCM-encrypted Google refresh token and one-time connect states. The owner check becomes a member check read from KV on every
request; Google calls use the caller's own token. Kompas gains the new states in Settings → Calendar (not on the list, connect,
disconnect) and an owner-only People section.

**Tech Stack:** Cloudflare Workers + KV, Web Crypto (AES-GCM), Expo SDK 58 / React Native web, Jest.

**Spec:** `docs/superpowers/specs/2026-12-10-kompas-for-friends-design.md`

## Global Constraints

- KV namespace binding `KOMPAS`; keys `member:<driveId>` → `{"name":string,"addedAt":number}`, `google:<driveId>` → encrypted
  refresh token, `connect:<state>` → `{"driveId":string}` with `expirationTtl: 600`.
- New secret `TOKEN_KEY`: base64 of 32 random bytes. `GOOGLE_REFRESH_TOKEN` is removed everywhere (code, env, guide).
- Drive ids are trimmed and lower-cased for every KV key and for the `OWNER_DRIVE_ID` comparison.
- Membership is read from KV on every request; only token → drive is cached in memory (10 minutes, as today).
- Google scopes: `https://www.googleapis.com/auth/calendar.events` and `https://www.googleapis.com/auth/calendar.calendarlist.readonly`;
  an approval missing either is not stored.
- The helper never logs or echoes tokens; refresh tokens are never sent to Kompas.
- Errors: 403 `{error:'not-member'}`, 409 `{error:'google-not-connected'}`, 502 `{error:'google-auth'}` (as today).
- Claude never enters secrets; the owner types them. No deploy, push or merge without the owner's go-ahead.
- Style: single quotes, print width 140 (`npx prettier --single-quote --print-width 140 --write <files>`); `npx tsc --noEmit` and
  `npx expo lint` clean; commit trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. A friend revokes Kompas at myaccount.google.com → the next call deletes the stored approval and Settings offers Connect again (Task 3).
2. `TOKEN_KEY` changed or a stored value corrupt → treated as not connected (409), never a 500 (Task 3).
3. The Google callback page reloaded or opened twice → "This link has expired" page, nothing stored twice (Task 4).
4. A member removed while their app is open → their next request is 403 not-member, not served from a cache (Task 2).
5. The owner pastes a friend's id with spaces or capitals → stored trimmed and lower-cased; removing themself is refused (Task 5).

---

### Task 1: KV store and token encryption

**Files:**
- Create: `helper/src/store.ts`, `tests/helper/fakeKv.ts`, `tests/helper/store.test.ts`
- Modify: `helper/src/env.ts`

**Interfaces:**
- Produces:
  - `env.ts`: `interface Kv { get(key: string): Promise<string | null>; put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void>; delete(key: string): Promise<void>; list(opts: { prefix: string }): Promise<{ keys: { name: string }[] }> }`; `Env` gains `KOMPAS?: Kv; TOKEN_KEY?: string`, loses `GOOGLE_REFRESH_TOKEN`.
  - `store.ts`: `normalizeDrive(id: string): string`; `createStore(kv: Kv, tokenKey: string)` returning
    `{ member(drive): Promise<Member | null>; members(): Promise<(Member & { driveId: string })[]>; addMember(drive, name, now: number): Promise<void>; removeMember(drive): Promise<void>; googleToken(drive): Promise<string | null>; setGoogleToken(drive, token): Promise<void>; deleteGoogleToken(drive): Promise<void>; putConnect(state, drive): Promise<void>; takeConnect(state): Promise<string | null> }`
    with `type Member = { name: string; addedAt: number }`.
  - `tests/helper/fakeKv.ts`: `fakeKv(): Kv & { data: Map<string, string>; ttl: Map<string, number> }`.

- [ ] **Step 1: Write the failing tests** in `tests/helper/store.test.ts` (`/** @jest-environment node */`):
  - `normalizeDrive(' AbC12 ')` → `'abc12'`.
  - `setGoogleToken('D1','refresh-1')` then `googleToken('d1')` → `'refresh-1'`; `kv.data.get('google:d1')` does not contain `'refresh-1'`.
  - Two writes of the same token give different stored values (fresh IV per write).
  - A store made with another 32-byte key reads `googleToken('d1')` → `null` (no throw); so does a stored value `'garbage'`.
  - `addMember('D2','Eva',5)`; `member('d2')` → `{ name: 'Eva', addedAt: 5 }`; `members()` → `[{ driveId: 'd2', name: 'Eva', addedAt: 5 }]`.
  - `putConnect('s1','D3')` stores with `ttl.get('connect:s1') === 600`; `takeConnect('s1')` → `'d3'`; a second `takeConnect('s1')` → `null`.
- [ ] **Step 2: Run** `npx jest tests/helper/store.test.ts` — Expected: FAIL, cannot find module `store`.
- [ ] **Step 3: Implement** `store.ts`: AES-GCM via `crypto.subtle.importKey('raw', base64 key)`, 12-byte random IV, stored as
  base64 `iv || ciphertext`; any decrypt or parse failure returns `null`. `removeMember` deletes the member key only (revoking is Task 5's job).
- [ ] **Step 4: Run** `npx jest tests/helper/store.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(helper): KV store with encrypted Google approvals`.

### Task 2: Member check

**Files:**
- Modify: `helper/src/owner.ts` (rename to `helper/src/members.ts`), `helper/src/index.ts`, `helper/src/http.ts`, `tests/helper/owner.test.ts` (→ `tests/helper/members.test.ts`), `tests/helper/routes.test.ts`, every helper test's `ENV`

**Interfaces:**
- Consumes: Task 1 `createStore`, `normalizeDrive`, `fakeKv`.
- Produces:
  - `members.ts`: `type Role = 'owner' | 'member' | 'not-member'`; `createMemberCheck(fetchFn, now)` → `(token, env) => Promise<{ role: Role; driveId: string } | 'bad-token' | 'graph-down' | 'not-set-up'>`. `not-set-up` when `OWNER_DRIVE_ID`, `KOMPAS` or `TOKEN_KEY` is missing.
  - `Ctx` gains `driveId: string; role: 'owner' | 'member'; store: ReturnType<typeof createStore>`.
  - `GET /whoami` (any good Microsoft token, before the member gate) → `{ driveId, role }`, role may be `'not-member'`.

- [ ] **Step 1: Write the failing tests** in `tests/helper/members.test.ts`:
  - Owner token `good-D1` with `OWNER_DRIVE_ID: 'd1'` → role `owner` (case differs on purpose).
  - `good-D2` with `member:d2` in KV → `member`; without → `not-member`.
  - "a removed member is refused on the next request": `good-D2` allowed, `kv.delete('member:d2')`, same token again → `not-member`, and Graph was asked only once (drive cached, membership not).
  - Through `createHandler`: a `not-member` calling `/calendars` → 403 `{ error: 'not-member' }`; `/whoami` → 200 `{ driveId: 'd2', role: 'not-member' }`; a missing `TOKEN_KEY` → 403 `{ error: 'not-set-up' }`.
- [ ] **Step 2: Run** `npx jest tests/helper` — Expected: the new tests FAIL.
- [ ] **Step 3: Implement** the check and wire it in `createHandler`; update the other helper tests' `ENV` to carry `KOMPAS: fakeKv()`, `TOKEN_KEY` (a fixed test key) and lower-case `OWNER_DRIVE_ID`.
- [ ] **Step 4: Run** `npx jest tests/helper` — Expected: PASS (Google tests may still use the old token path until Task 3; keep them green).
- [ ] **Step 5: Commit** `feat(helper): owner and invited members pass the helper`.

### Task 3: Google per person

**Files:**
- Modify: `helper/src/google.ts`, `tests/helper/google.test.ts`

**Interfaces:**
- Consumes: `ctx.driveId`, `ctx.store.googleToken/deleteGoogleToken`.
- Produces: access tokens cached per drive (`Map<string, { token; until }>`); new GoogleError kind `'not-connected'` → 409 `{ error: 'google-not-connected' }`.

- [ ] **Step 1: Write the failing tests**:
  - Two members each with a stored token: `/calendars` for each sends a token request with their own `refresh_token`, and Google sees `Bearer AT-d1` / `Bearer AT-d2` (fake token route answers `AT-<refresh>`).
  - No stored token → 409 `{ error: 'google-not-connected' }`, no call to Google.
  - Token endpoint answers 400 `invalid_grant` → 502 `{ error: 'google-auth' }` and `kv.data.has('google:d1')` is false.
  - Stored value undecryptable → 409 `google-not-connected`.
  - The existing reuse test keeps its shape but per drive.
- [ ] **Step 2: Run** `npx jest tests/helper/google.test.ts` — Expected: new tests FAIL.
- [ ] **Step 3: Implement**: `accessToken(ctx, env)` reads `ctx.store.googleToken(ctx.driveId)`; Google 401 clears that drive's cached access token only.
- [ ] **Step 4: Run** `npx jest tests/helper` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(helper): each person's Google calendar with their own approval`.

### Task 4: Connect and disconnect

**Files:**
- Modify: `helper/src/oauth.ts`, `helper/src/index.ts`, `tests/helper/oauth.test.ts`

**Interfaces:**
- Consumes: Task 1 store, Task 2 `Ctx`.
- Produces:
  - `POST /google/connect` (member route) → `{ url }`; Google URL with `client_id`, `redirect_uri=<origin>/oauth/callback`, `response_type=code`, `access_type=offline`, `prompt=consent`, both scopes, `state` = 32 random bytes as hex; stores `connect:<state>`.
  - `GET /oauth/callback?code&state` (no Microsoft token) → HTML page.
  - `POST /google/disconnect` (member route) → 204; posts the refresh token to `https://oauth2.googleapis.com/revoke` (`token=<refresh>`, form-encoded), deletes it either way.
  - `revokeGoogle(fetchFn, refresh): Promise<void>` exported from `oauth.ts` (Task 5 uses it).
- Copy (exact): expired state → `<h1>This link has expired</h1><p>Start again from Kompas Settings.</p>` (400); missing scope → `<h1>Calendar access was not granted</h1><p>Approve both calendar permissions. Start again from Kompas Settings.</p>` (400); success → `<h1>Google Calendar connected</h1><p><a href="https://samuell129.github.io/kompas/">Go back to Kompas</a></p>`.

- [ ] **Step 1: Write the failing tests**:
  - Connect as `good-D2` (member) → `url` has the params above; `kv.data` has `connect:<state>` = d2.
  - Callback with that state; token endpoint answers `{ refresh_token: 'R2', scope: '<both scopes, space-separated>' }` → 200 page contains "Google Calendar connected"; `googleToken('d2')` → `'R2'`; the page body does not contain `R2`.
  - Same callback again → 400 "This link has expired"; token endpoint called once in total.
  - Scope answer with only `calendar.events` → 400 "Calendar access was not granted"; nothing stored.
  - Callback with an unknown state → 400 expired page, token endpoint not called.
  - Disconnect → 204, revoke endpoint called with `token=R2`, `googleToken('d2')` → null; revoke answering 400 still deletes.
  - `/oauth/start` → 404 (the old one-time page is gone).
- [ ] **Step 2: Run** `npx jest tests/helper/oauth.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement**: the callback runs before the token check in `createHandler` (as `oauthRoute` does today); connect/disconnect are a route after the member gate.
- [ ] **Step 4: Run** `npx jest tests/helper` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(helper): connect and disconnect Google Calendar per person`.

### Task 5: Invite list routes

**Files:**
- Create: `helper/src/membersRoute.ts`, `tests/helper/membersRoute.test.ts`
- Modify: `helper/src/index.ts`

**Interfaces:**
- Consumes: store, `revokeGoogle`, `ctx.role`.
- Produces: `GET /members` → `{ members: { driveId; name; addedAt; googleConnected: boolean; owner: boolean }[] }` with the owner first (name `'You'`, `addedAt: 0`); `PUT /members/<id>` body `{ name }` → 204; `DELETE /members/<id>` → 204. Non-owner → 403 `{ error: 'owner-only' }`.

- [ ] **Step 1: Write the failing tests**:
  - Owner lists → owner row first with `owner: true`, then `d2` with `googleConnected` true/false by stored token.
  - `PUT /members/%20AbC%20` `{ name: ' Eva ' }` → `member:abc` = `{ name: 'Eva', addedAt: now }`; empty name or empty id → 400 `{ error: 'bad-member' }`.
  - `DELETE /members/d2` → member and `google:d2` gone, revoke called with d2's token.
  - `DELETE` or `PUT` of the owner's own id → 400 `{ error: 'owner' }`.
  - A member calling any of these → 403 `owner-only`.
- [ ] **Step 2: Run** `npx jest tests/helper/membersRoute.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** and add the route to the default handler's list.
- [ ] **Step 4: Run** `npx jest tests/helper` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(helper): the owner's invite list`.

### Task 6: Kompas talks to the shared helper

**Files:**
- Modify: `src/calendar/helperClient.ts`, `src/calendar/EventsProvider.tsx`, `src/calendar/CalendarScreen.tsx`, `src/calendar/EventScreen.tsx`, `tests/calendar/helperClient.test.ts`, test fakes that implement `HelperClient`

**Interfaces:**
- Produces:
  - `HelperErrorKind`: `'not-owner'` renamed `'not-member'`; new `'google-not-connected'`.
  - `HelperClient`: `whoami(): Promise<{ driveId: string; role: 'owner' | 'member' | 'not-member' }>` (replaces the string form); `connectGoogle(): Promise<string>` (the url); `disconnectGoogle(): Promise<void>`; `members(): Promise<HelperMember[]>`; `addMember(driveId: string, name: string): Promise<void>`; `removeMember(driveId: string): Promise<void>`; `HelperMember = { driveId; name; addedAt; googleConnected; owner }`.
  - `EventsStatus`: `'not-owner'` → `'not-member'`; new `'google-not-connected'`.
- Copy (exact), `statusNote`: `'not-member'` → `'Not on this Kompas yet — see Settings'`; `'google-not-connected'` → `'Google Calendar not connected — see Settings'`.

- [ ] **Step 1: Write the failing tests** in `tests/calendar/helperClient.test.ts`: 403 `{error:'not-member'}` → kind `not-member`; 409 `{error:'google-not-connected'}` → `google-not-connected`; `connectGoogle()` posts `/google/connect` and returns `url`; `addMember('x','Eva')` sends `PUT /members/x` `{ name: 'Eva' }`; `whoami()` returns the object. A CalendarScreen test: status `google-not-connected` shows "Google Calendar not connected — see Settings".
- [ ] **Step 2: Run** `npx jest tests/calendar` — Expected: FAIL.
- [ ] **Step 3: Implement**; rename every `not-owner` use (`grep -rn "not-owner" src tests` → none left).
- [ ] **Step 4: Run** `npx jest` — Expected: all suites PASS.
- [ ] **Step 5: Commit** `feat(calendar): Kompas speaks the shared helper's answers`.

### Task 7: Settings — connect, not on the list, People

**Files:**
- Modify: `src/settings/CalendarSettings.tsx`, `tests/settings/calendarSettings.test.tsx`
- Create: `src/settings/PeopleSection.tsx`, `tests/settings/peopleSection.test.tsx`

**Interfaces:**
- Consumes: Task 6 client methods and statuses; `confirmAction(title, message, confirmLabel, cb)` (existing).
- Copy (exact):
  - not-member: `You are not on this Kompas yet. Send this id to the person who invited you:` + id + **Copy** (label "Copy Kompas id"). The id comes from `whoami()` on showing the state.
  - google-not-connected: **Connect Google Calendar**. After it opens the url (`Linking.openURL` from `expo-linking`/`react-native`): `Approve in the browser, then come back.` and a button **Done** that reloads calendars; on success `Connected — calendars may take a minute to appear`.
  - live: a secondary button **Disconnect Google Calendar**, confirm `Disconnect Google Calendar?` / `Kompas stops showing your Google events. Your calendar itself does not change.` / `Disconnect`.
  - google-auth: `Google access needs renewing.` + **Connect Google Calendar** (replaces "Do step 5…").
  - People (only when `whoami().role === 'owner'`): heading `People`; owner row `You` without Remove; each member `name` + `Google connected` / `Google not connected` + Remove (accessibility `Remove <name>`, confirm `Remove <name>?` / `They lose access to this Kompas and their Google approval is deleted.` / `Remove`); fields `Kompas id`, `Name`, **Add**; errors `Couldn't reach the helper.` and `Fill in both the id and the name.`
- [ ] **Step 1: Write the failing tests**: each state above renders its copy; Connect calls `connectGoogle` then `Linking.openURL(url)`; Done calls `calendars` again; Disconnect after confirm calls `disconnectGoogle`; People hidden for role `member`; Add calls `addMember(id, name)` and reloads; Remove after confirm calls `removeMember`; Add with an empty field shows the fill-in error and calls nothing.
- [ ] **Step 2: Run** `npx jest tests/settings` — Expected: FAIL.
- [ ] **Step 3: Implement**; remove "Show my drive id" and the step-5/step-6 guide copy.
- [ ] **Step 4: Run** `npx jest`, `npx tsc --noEmit`, `npx expo lint` — Expected: all clean.
- [ ] **Step 5: Commit** `feat(settings): connect Google Calendar and invite people`.

### Task 8: Config, guide and privacy page

**Files:**
- Modify: `helper/wrangler.toml`, `docs/calendar-helper-setup.md`, `public/privacy.html`, `helper/README.md`, `docs/superpowers/2026-12-08-stage-3-check.md`

- [ ] **Step 1:** `wrangler.toml` gains `[[kv_namespaces]]` `binding = "KOMPAS"`, `id = "PASTE-THE-ID-HERE"` with a comment pointing at the guide (the owner pastes the real id; it is not a secret).
- [ ] **Step 2:** Guide: steps 1–4 stay; new step 5 `npx.cmd wrangler@4 kv namespace create KOMPAS` → id into `wrangler.toml`; step 6 `TOKEN_KEY` (generate with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`, then `secret put TOKEN_KEY`) and `OWNER_DRIVE_ID` (from Settings, "not on this Kompas" id); step 7 deploy, then **Connect Google Calendar** in Settings. New section "Inviting a friend". Remove every `GOOGLE_REFRESH_TOKEN` mention.
- [ ] **Step 3:** Privacy page rewritten per spec: Kompas is for its owner and the friends the owner invites; stored in the owner's Cloudflare account: each member's encrypted Google approval and the name the owner gave them; events are never stored on the server; removal by Disconnect, by the owner removing the member, or myaccount.google.com/permissions. No e-mail or personal details.
- [ ] **Step 4:** Stage-3 check list: checks for a second account (not on the list → added → connect → own events → removed).
- [ ] **Step 5: Run** `grep -rn "GOOGLE_REFRESH_TOKEN" helper src docs/calendar-helper-setup.md` — Expected: no output. `npx jest` PASS. Commit `docs: friends setup guide, privacy page, KV binding`.
