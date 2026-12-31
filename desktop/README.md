# Kompas for the PC

An Electron window onto the live web app (https://samuell129.github.io/kompas/), with its own
Microsoft sign-in. The web sign-in ends after 24 hours (Microsoft's limit for web pages); this one
signs in with a code, like the phone app, and lasts about 90 days, renewed each time Kompas syncs.
The sign-in is saved encrypted for your Windows user.

Every web deploy reaches the PC app on its next start: there is nothing to reinstall. The browser part inside
(Electron) is the exception: it doesn't update itself. About once a month run
`npm install electron@latest`, raise `version` in `package.json`, run `npm run dist` and install the result.

Reminders: Kompas gives the app its list and the app shows Windows notifications while it runs (`ringer.js`), also
minimized. Nothing comes while the app is closed. Turned on in Settings → Reminders, on each PC.

- `npm install` once, in this folder.
- `npm start`: run it.
- `npm run dev`: run it against the local dev server (`npx expo start --web --port 8081`).
- `npm run dist`: build the installer, `dist/Kompas Setup <version>.exe`. It is not code-signed, so
  Windows SmartScreen asks once: More info, then Run anyway.
