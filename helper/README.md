# Kompas calendar helper

A Cloudflare Worker that only the owner and the friends the owner invites can use: it reads and edits each person's Google Calendar for Kompas and
fetches the verse of the day (spec section 6 and 7). No dependencies; tests live in `tests/helper/`.

Deploy from this folder (the owner, signed in with `npx wrangler@4 login`):

    npx wrangler@4 deploy

A KV namespace bound as `KOMPAS` holds each person's encrypted Google approval (create it with
`npx wrangler@4 kv namespace create KOMPAS` and paste the id into `wrangler.toml`).

Reminders use a Durable Object class (`Reminders`, in `wrangler.toml`), one object per person. `wrangler deploy` creates it;
there is nothing to set up. It keeps the times and messages Kompas has already locked, and its own signing key.

Secrets (each set with `npx wrangler@4 secret put <NAME>`, typed by the owner, never committed):

- `TOKEN_KEY`: base64 of 32 random bytes; encrypts the stored approvals. Changing it disconnects everyone.
- `OWNER_DRIVE_ID`: the owner's OneDrive id (Kompas → Settings → Calendar, shown while the helper is not set up)
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`: the Google Cloud OAuth client (redirect URI `<helper address>/oauth/callback`)

The full walk-through is `docs/calendar-helper-setup.md`.
