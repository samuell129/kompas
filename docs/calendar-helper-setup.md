# Setting up the calendar helper

Kompas shows and edits your Google Calendar through a small helper of your own: a Cloudflare Worker
(free plan) in the `helper/` folder. Only you and the friends you invite can use it. It checks every
request against your OneDrive and against the invite list.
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

## 2. A place for the approvals, then put the helper online

The helper keeps each person's encrypted Google approval in a small store (a KV namespace). Make it
first, in the `helper` folder:

```powershell
npx.cmd wrangler@4 kv namespace create KOMPAS
```

It prints an `id`. Open `helper/wrangler.toml` and replace `PASTE-THE-ID-HERE` with it. The id is not a
secret. Then deploy:

```powershell
npx.cmd wrangler@4 deploy
```

If you already deployed before this step existed, do the KV part now, then deploy again.

At the end it prints an address like `https://kompas-helper.<your-name>.workers.dev`.
**Tell Claude this address.** It goes into `src/config.ts` as `HELPER_URL`. Call it *the helper address* below.

## 3. Google Cloud project

1. Open <https://console.cloud.google.com/>, then **Select a project → New project**. Name: `Kompas`. **Create**.
2. **APIs & Services → Library**. Search **Google Calendar API**, then **Enable**.
3. **APIs & Services → OAuth consent screen**. Google now calls it **Google Auth Platform**, with
   **Branding**, **Audience**, **Data Access** and **Clients** in its left menu:
   - **Branding:** app name `Kompas`, your e-mail as support and developer contact. Also set
     **Application home page** `https://samuell129.github.io/kompas/`, **Application privacy policy link**
     `https://samuell129.github.io/kompas/privacy.html` and **Authorized domain** `samuell129.github.io`.
     Google refuses **Publish app** without these, and the privacy page must already be online (it goes
     online with the next web deploy).
   - **Audience:** user type **External**.
   - **Data Access → Add or remove scopes:** add `.../auth/calendar.events` and
     `.../auth/calendar.calendarlist.readonly`.
   - **Audience → Publish app → In production.** Without this, Google ends each approval after 7 days.
     Google says the app is not verified. That is expected for a small private app.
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

## 5. Two secrets: TOKEN_KEY and OWNER_DRIVE_ID

1. **TOKEN_KEY** locks the stored approvals. Make it in your own terminal:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   npx.cmd wrangler@4 secret put TOKEN_KEY
   ```

   Paste the line the first command printed. Keep it private and never paste it into a chat. If you
   change it later, everyone is disconnected and has to connect again.
2. **OWNER_DRIVE_ID** says which OneDrive is yours. In Kompas (signed in): **Settings → Calendar**. While
   the helper is not set up it shows `The helper is not set up yet. Your Kompas id (for OWNER_DRIVE_ID):`
   and the id. Press **Copy**, then:

   ```powershell
   npx.cmd wrangler@4 secret put OWNER_DRIVE_ID
   ```

   Paste the id.

## 6. Deploy again, then connect Google

Deploy again so the helper picks up the KV namespace and secrets:

```powershell
npx.cmd wrangler@4 deploy
```

Then in Kompas: **Settings → Calendar → Connect Google Calendar**. Approve in the browser. Google warns
**Google hasn't verified this app**. Choose **Advanced → Go to Kompas (unsafe)** and allow both
permissions. Back in Kompas, press **Done**.

## 7. Check

**Settings → Calendar** says **Connected** and lists your Google calendars (they can take a minute to
appear). Open **Calendar**: your events are there. As the owner you also see **People**.

## Inviting a friend

1. The friend opens Kompas on the web, signs in with their Microsoft account and goes to
   **Settings → Calendar**. It says `You are not on this Kompas yet. Send this id to the person who invited
   you:` with their id and **Copy**. They send you that id.
2. In **Settings → Calendar → People**, paste the id, type their name and press **Add**.
3. The friend reopens **Settings → Calendar**, presses **Connect Google Calendar**, approves in the
   browser (same Google warning, same **Advanced → Go to Kompas (unsafe)**), then presses **Done**.
4. To remove someone, press **Remove** next to their name. That also deletes and revokes their Google
   approval. They can also press **Disconnect Google Calendar** themselves.

Friends use the web app. Their notes stay in their own OneDrive.

## If it stops working

- **"Google access needs renewing"** in Kompas means Google ended the approval. Go to **Settings →
  Calendar → Connect Google Calendar** and approve again.
- **"You are not on this Kompas yet"** means the owner has not added your id. Send the id shown there to
  the owner, who adds it in **People**.
- **"Not your account"** means a different Microsoft account is signed in to Kompas than the one that was
  added (for the owner, the one in step 5).
- The verse of the day comes from bible.com. If it stops arriving, bible.com may be refusing the helper;
  the rest still works.
