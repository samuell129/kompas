# Kompas for friends: design

Date: 2026-12-10. Builds on Stage 3 (calendar helper, `helper/`) and the iCal calendars design (`2026-12-10-ical-calendars-design.md`).

## Intent

The owner wants to offer Kompas to friends: **the whole app, each friend with their own Google Calendar.** Notes, tasks, habits and
the journal already live in each person's own OneDrive (`Apps/Kompas`), so they need no change. The calendar helper is
single-owner today (one `OWNER_DRIVE_ID`, one `GOOGLE_REFRESH_TOKEN` secret); it becomes shared by the owner and the friends
the owner invites.

## Goals

- A friend opens the web app (https://samuell129.github.io/kompas/), signs in with their Microsoft account, asks the owner to be
  added, and once added connects **their own** Google Calendar from Settings. From then on Kompas works for them as for the owner:
  their Google calendars, their iCal calendars, the verse of the day.
- The owner manages who is in, in Kompas: add a friend by their Kompas id, see who is added, remove someone.
- The owner's own calendar connects the same way as a friend's (no more refresh token pasted into a secret).
- Each person only ever reaches their own Google data.

## Non-goals

- Google verification (removing the "Google hasn't verified this app" warning). Friends click through it once; the cap is
  100 users, enough for friends.
- Friends on the phone app (Expo Go / an iOS build). Friends use the web app, which can be added to the Home Screen.
- Shared calendars or anything shared between friends. Each person's data stays theirs.
- Invite codes or self-sign-up.

## Anti-goals (a failure even if it works)

- **A stranger using the helper.** Only the owner and invited friends get past the helper's check.
- **One person reaching another's calendar.** Every Google call uses the approval stored for the caller's own OneDrive.
- **Google approvals readable at rest.** Refresh tokens are stored encrypted; the key is a Worker secret, never in the repo or
  in Cloudflare's storage.
- **Secrets in the repo or the chat.** The owner types every secret into wrangler; Claude never sees them.
- **The connect flow approving the wrong person.** A Google approval is bound to the Kompas user who started it (one-time state).

## Constraints

- Cloudflare free plan [Probable]: Workers KV allows about 100 000 reads and 1 000 writes a day, and a write can take up to
  about 60 seconds to be seen everywhere. Enough for a group of friends; the design writes only on connect, disconnect and
  invite changes.
- `calendar.events` is a sensitive Google scope [Probable]: an unverified app in production allows up to 100 users, each
  seeing the unverified-app warning once.
- The web app is public; the helper address is public. Every helper route except the Google callback needs a Microsoft token.
- Kompas's Microsoft sign-in already accepts any personal Microsoft account (`AUTHORITY` = `consumers`, app-folder scope).
- Expo SDK 58, TDD, `npx tsc --noEmit` and `npx expo lint` clean; the owner does every account and secret step.

## Approaches

1. **Shared helper storing each person's Google approval (chosen by the owner, 2026-12-10).** The helper keeps each person's
   refresh token in Cloudflare KV, encrypted, keyed by their OneDrive id. Works on web and phone, reuses Stage 3. Costs: the owner
   holds friends' Google approvals; the privacy page must say so.
2. **Kompas talks to Google directly, nothing stored.** No server-side approvals, but Google gives a browser-only app no
   long-lived approval (re-asks on each device) and Google sign-in is poor inside Expo Go; Stage 3's editing would be rebuilt.
3. **Each friend runs their own helper.** No shared data, but a 30-minute technical setup per friend.

Who may use it (chosen by the owner, 2026-12-10): **an invite list the owner manages in Kompas** (rather than invite codes,
or open to anyone signed in).

## Design

### People

- **The owner**: the OneDrive in `OWNER_DRIVE_ID` (kept as today).
- **Members**: OneDrive ids on the invite list. The owner is always a member.
- A **Kompas id** is the OneDrive drive id the helper already reads from Graph (`/me/drive/special/approot`).

### Storage (Cloudflare KV namespace `KOMPAS`, bound in `helper/wrangler.toml`)

| Key | Value |
|---|---|
| `member:<driveId>` | `{ name: string, addedAt: number }` — the name the owner gave |
| `google:<driveId>` | the Google refresh token, AES-GCM encrypted with the secret `TOKEN_KEY` (base64, 32 bytes) |
| `connect:<state>` | `{ driveId, until }` — a one-time connect state, 10 minutes, deleted on use (KV `expirationTtl`) |

New Worker secret: `TOKEN_KEY` (the owner generates it with a command in the guide). `GOOGLE_REFRESH_TOKEN` is no longer used.

### The helper's check

`createOwnerCheck` becomes a member check returning `'owner' | 'member' | 'not-member' | 'bad-token' | 'graph-down' | 'not-set-up'`.
`not-set-up` while `OWNER_DRIVE_ID` or the KV binding is missing. Members (and the owner) pass to every route; `not-member`
answers 403 `{error:'not-member', driveId}` so Kompas can show the friend their id to send to the owner.
Only the token → drive mapping is remembered in memory (10 minutes, as today). **Membership is read from KV on every
request**, so Remove and Add take effect as soon as KV has the change (up to about a minute), not after a 10-minute cache.
Drive ids are lower-cased for every KV key and for the `OWNER_DRIVE_ID` comparison.

### Google per person

- Every Google route takes the access token for the **caller's** drive: refresh token from `google:<driveId>`, decrypted;
  access tokens cached in memory per drive (until expiry).
- No stored approval → 409 `{error:'google-not-connected'}`. A refresh refused by Google (revoked, expired) → the stored
  approval is deleted and the answer is `google-auth` as today, so Settings offers to connect again.

### Connect and disconnect

1. Settings → Calendar → **Connect Google Calendar**. Kompas calls `POST /google/connect` (Microsoft token). The helper stores
   `connect:<random state>` → the caller's drive and answers `{ url }`: Google's approval page with that `state`,
   `access_type=offline`, `prompt=consent`, the two scopes, redirect `<helper>/oauth/callback`.
2. Kompas opens the URL in the browser (web: same tab or new tab; phone: the system browser).
3. `/oauth/callback?code&state` (no Microsoft token — Google redirects here): looks up and deletes `connect:<state>`; unknown or
   expired → an error page "This link has expired — start again from Kompas Settings". Exchanges the code; if Google's answer
   does not grant both scopes (a person can untick them) nothing is stored and the page says which access is missing. Encrypts
   and stores the refresh token under that drive, and shows "Google Calendar connected — go back to Kompas" with a link to the web app.
4. Back in Kompas, Settings reloads the calendar list (on focus / a "Done" button).
- **Disconnect Google Calendar** (Settings): `POST /google/disconnect` revokes the token at Google
  (`https://oauth2.googleapis.com/revoke`) and deletes `google:<driveId>`. The person's settings (calendar choices, iCal
  calendars) stay in their OneDrive.

### Invite list (owner only)

- `GET /members` → `[{ driveId, name, addedAt, googleConnected }]`; `PUT /members/<driveId>` `{ name }` adds or renames;
  `DELETE /members/<driveId>` removes the member **and deletes their Google approval** (revoked at Google). The owner can not
  remove themself. Non-owners get 403 on these routes.
- Settings → **People** (only for the owner): the owner first, as a row that can not be removed; then the list with name, "Google connected" or not, and Remove (asks first); a field
  "Kompas id" + "Name" + **Add**.

### What a friend sees

- Signed in, not invited: Settings → Calendar shows "You are not on this Kompas yet. Send this id to the person who invited you:"
  with the id and **Copy**. The Calendar tab and Today say "Calendar not connected — see Settings" (as for not-set-up today).
- Invited, Google not connected: **Connect Google Calendar**.
- Connected: everything as for the owner, including iCal calendars and the verse.

### Privacy page and Google consent

- `public/privacy.html` is rewritten for the owner and invited friends: what is stored (each member's encrypted Google approval
  and their name as the owner typed it, in the owner's Cloudflare account), what is not (events are never stored on the server),
  removal (Disconnect in Settings, being removed by the owner, or myaccount.google.com/permissions). Published to GitHub Pages
  only with the owner's go-ahead.
- The consent screen's homepage and privacy URLs point at the GitHub Pages site; then **Publish app → In production**.

### Switching over

The owner has not finished the single-owner Google steps yet (no `GOOGLE_REFRESH_TOKEN` set, 2026-12-10), so there is nothing to
carry over: the old `oauth.ts` one-time page and every use of `GOOGLE_REFRESH_TOKEN` are removed, and the guide's order is
deploy → KV namespace → `TOKEN_KEY` and `OWNER_DRIVE_ID` → Connect Google Calendar in Settings. No bridge for an old token.

### Setup guide

`docs/calendar-helper-setup.md` changes: steps 1–4 stay; new steps create the KV namespace (`wrangler kv namespace create
KOMPAS`, its id into `wrangler.toml`), set `TOKEN_KEY` and `OWNER_DRIVE_ID`; the old step 5 (refresh token secret) is replaced
by "Connect Google Calendar" in Settings. A short "Inviting a friend" section.

## Decided by the owner

- Friends get the whole app with their own Google Calendar (2026-12-10).
- Option 1: a shared helper storing each person's approval (2026-12-10).
- Who gets in: an invite list the owner manages in Kompas (2026-12-10).

## My calls (correct me)

- The owner connects Google the same way as friends; `GOOGLE_REFRESH_TOKEN` is dropped.
- Refresh tokens encrypted with AES-GCM under a `TOKEN_KEY` secret; KV holds only ciphertext.
- The Kompas id shown to friends is their OneDrive drive id (already used for "Show my drive id").
- Removing a member also deletes and revokes their Google approval.
- Friends use the web app; the phone app stays the owner's.
- Membership read from KV on every request (only token → drive is cached), so removal is near-immediate.
- No bridge for `GOOGLE_REFRESH_TOKEN`: it was never set.
- The callback refuses an approval missing either scope; drive ids are lower-cased; access tokens are cached per drive.
- After connecting, a KV write may take up to a minute to be seen everywhere; Settings says "Connected — calendars may take a
  minute to appear" rather than building around it.

## Left to the builder

- How the connect page is opened per platform (`Linking.openURL`, `window.open`), and how Settings notices the return.
- Exact copy of Settings rows within the description above.
- Error copy for helper failures in the People section.
- Encryption details (IV per write, encoding) within AES-GCM via Web Crypto.
