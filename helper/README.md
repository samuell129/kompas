# Kompas calendar helper

A Cloudflare Worker that only the owner can use: it reads and edits Google Calendar for Kompas and
fetches the verse of the day (spec section 6 and 7). No dependencies; tests live in `tests/helper/`.

Deploy from this folder (the owner, signed in with `npx wrangler@4 login`):

    npx wrangler@4 deploy

Secrets (each set with `npx wrangler@4 secret put <NAME>`, typed by the owner, never committed):

- `OWNER_DRIVE_ID`: the owner's OneDrive id (Kompas → Settings → Calendar → Show my drive id)
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`: the Google Cloud OAuth client
- `GOOGLE_REFRESH_TOKEN`: shown once by `/oauth/callback` after the owner approves Google access

The full walk-through is `docs/calendar-helper-setup.md`.
