# Setting up the calendar helper

Kompas shows and edits your Google Calendar through a small helper of your own: a Cloudflare Worker
(free plan) in the `helper/` folder. Only you can use it. It checks every request against your OneDrive.
You do these steps yourself, typing every password and key; Claude never enters them.

You need about 30 minutes, a PowerShell window in the project folder, and your Google account.
PowerShell blocks scripts here, so type `npx.cmd` where the steps say `npx`.

## 1. Cloudflare account

1. Make a free account at <https://dash.cloudflare.com/sign-up>.
2. In PowerShell:

   ```powershell
   cd helper
   npx.cmd wrangler@4 login
   ```

   A browser opens. Allow access. PowerShell says **Successfully logged in**.

## 2. Put the helper online

```powershell
npx.cmd wrangler@4 deploy
```

At the end it prints an address like `https://kompas-helper.<your-name>.workers.dev`.
**Tell Claude this address.** It goes into `src/config.ts` as `HELPER_URL`. Call it *the helper address* below.

## 3. Google Cloud project

1. Open <https://console.cloud.google.com/>, then **Select a project → New project**. Name: `Kompas`. **Create**.
2. **APIs & Services → Library**. Search **Google Calendar API**, then **Enable**.
3. **APIs & Services → OAuth consent screen** (Google may call it **Google Auth Platform → Branding**):
   - User type **External**. App name `Kompas`. Your e-mail as support and developer contact.
   - Scopes: add `.../auth/calendar.events` and `.../auth/calendar.calendarlist.readonly`.
   - **Audience → Publish app → In production.** Without this, Google ends the approval after 7 days.
     Google says the app is not verified. That is expected for a personal app.
4. **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Type **Web application**, name `Kompas helper`.
   - **Authorized redirect URIs:** the helper address plus `/oauth/callback`, for example
     `https://kompas-helper.<your-name>.workers.dev/oauth/callback`.
   - **Create.** Google shows a **Client ID** and a **Client secret**. Keep that window open.

## 4. Give the helper the client

In the `helper` folder:

```powershell
npx.cmd wrangler@4 secret put GOOGLE_CLIENT_ID
```

Paste the Client ID when it asks. Then:

```powershell
npx.cmd wrangler@4 secret put GOOGLE_CLIENT_SECRET
```

Paste the Client secret. Each command says **Success! Uploaded secret**.

## 5. Approve Google access once

1. Open the helper address plus `/oauth/start` in your browser.
2. Pick your Google account. Google warns **Google hasn't verified this app**. Choose **Advanced → Go to
   Kompas (unsafe)**. It is your own app. Allow both permissions.
3. A page **Google access approved** shows a long code and a command. Run the command:

   ```powershell
   npx.cmd wrangler@4 secret put GOOGLE_REFRESH_TOKEN
   ```

   Paste the code. From now on `/oauth/start` no longer works, for anyone.

## 6. Tell the helper which OneDrive is yours

1. In Kompas (signed in): **Settings → Calendar → Show my drive id**. Press **Copy**.
2. In PowerShell:

   ```powershell
   npx.cmd wrangler@4 secret put OWNER_DRIVE_ID
   ```

   Paste the id.

## 7. Check

**Settings → Calendar** says **Connected** and lists your Google calendars. Open **Calendar**: your
events are there.

## If it stops working

- **"Google access needs renewing"** in Kompas means Google ended the approval. To fix it:
  1. Remove the old token with `npx.cmd wrangler@4 secret delete GOOGLE_REFRESH_TOKEN`.
  2. Do step 5 again.
- **"Not your account"** means a different Microsoft account is signed in to Kompas than the one in step 6.
- The verse of the day comes from bible.com. If it stops arriving, bible.com may be refusing the helper;
  the rest still works.
