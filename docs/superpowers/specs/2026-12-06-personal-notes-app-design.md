# Personal Notes App: Design

Date: 2026-12-06 · Status: draft for approval · App name: **Kompas**

## 1. Intent

A personal app in the spirit of Obsidian for one person: storing ideas, notes, and later habits and projects, with more features to come. The same data is on the Windows PC and the iPhone. The owner builds it for themself in React / Expo, so it should stay simple enough to understand and extend.

The data must stay the owner's: plain Markdown files in their own OneDrive that can be read without the app.

## 2. Goals, non-goals, anti-goals

**Goals for the first usable version (v1)**
- Create, edit, delete and list notes written in Markdown, with a rendered preview.
- **Quick idea capture**: open the app and type an idea with no navigation. Sort it later.
- The same data on the PC and the iPhone, synced through OneDrive.
- Reading and writing work offline. Changes sync when a connection is back.

**Later (designed for, not built in v1)**
- `[[links]]`, backlinks, tags, full-text search
- Habit tracking (daily check-off, streaks)
- Project tracking (status, tasks, linked notes)

**Non-goals**
- Multiple users, sharing, real-time collaboration
- A rich-text (WYSIWYG) editor
- Publishing to the App Store, or Android (Android may come for free from Expo but isn't targeted)

**Anti-goals (failure even if it "works")**
- **Losing or silently overwriting text.** Every conflict keeps both versions.
- Data locked in a format only this app can read.
- Capture that takes more than about two taps from opening the app.

## 3. Constraints

- PC: Windows 11. Phone: iPhone.
- Free Apple account, no $99 developer membership for now. The iPhone side runs in **Expo Go**, so v1 may only use libraries that Expo Go includes (no custom native modules).
- Personal Microsoft account with OneDrive.
- The owner is learning React. Prefer well-known libraries and readable code over clever code.

## 4. Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| **A. Same sync on both devices**: PC and iPhone both run the same Expo app (web on the PC, Expo Go on the phone) and both talk to OneDrive through the Microsoft Graph API | One sync engine to build and debug. Files still appear in the local OneDrive folder through Windows' own sync. Syncing between devices needs internet; offline work uses a local cache. | **Chosen by the owner** |
| B. Electron on the PC reading the local OneDrive folder; Graph API on the phone | Fully offline on the PC, but two sync paths that must agree, plus Electron packaging | Rejected: doubles the hardest part |
| iCloud | Needs a native module (not in Expo Go); iCloud for Windows is unreliable | Rejected |
| Own backend (Supabase, PocketBase) | Easier sync, but data isn't plain files and a server has to run | Rejected |

## 5. Decided design

### 5.1 Stack
- Expo, TypeScript, Expo Router. Pin the SDK the App Store's Expo Go supports when the project starts. When Expo Go moves to a new SDK, the project has to be upgraded too (about twice a year).
- **PC**: the Expo web build, used in Edge or Chrome and installed as a desktop app (PWA, through the browser's "Install app"). In development it runs from `npx expo start --web`. **Hosted on GitHub Pages** (chosen by the owner): a static export (`npx expo export -p web`) with `experiments.baseUrl` set to the repo path, deployed by one script. Only the app's code is public; no notes ever go there.
- **iPhone**: Expo Go, loading the app from **EAS Update** (chosen by the owner, free Expo account), so the phone works when the PC is off. After changes, run `eas update` to publish.

### 5.2 Where the data lives
- The app uses OneDrive's **app folder** (Graph `special/approot`), which appears as `OneDrive/Apps/Kompas/`. It asks for the `Files.ReadWrite.AppFolder` permission, so it can't see the rest of the OneDrive.
- Layout:
  ```
  Apps/Kompas/
    inbox/        quick-captured ideas, one file each
    notes/        regular notes
    habits/       (later) one file per day, e.g. 2026-12-06.md
    projects/     (later) one file per project
    .kompas/      app settings (JSON)
  ```
- **One file per item, always.** No shared index file that both devices edit.

### 5.3 File format
Markdown with YAML frontmatter:
```markdown
---
id: 01JEX3K9Q2V7...        # ULID, permanent identity
type: note                 # note | idea (later: habit-day, project)
created: 2026-12-06T14:32:00+01:00
updated: 2026-12-06T14:40:12+01:00
tags: []
---
# Title is the first heading (or the first line if there is no heading)

Body in Markdown.
```
- The `id` is the identity. The file name is only a readable label.
- **Changing a note's title renames its file** (chosen by the owner) to `<slug-of-new-title>.md`. To avoid a burst of renames while typing, the rename happens when the note is closed or after about 5 seconds without title changes. Inbox ideas keep their timestamp name until "Make note". Renames are synced as OneDrive moves (see 5.6).
- **Files without frontmatter** (e.g. written by hand): listed and editable like any note. An `id` and frontmatter are added the first time the app saves them (builder's call).
- File names: notes use `notes/<slug-of-title>.md` (with `-2`, `-3` added on a clash). Captured ideas use `inbox/<YYYY-MM-DD-HHmmss>-<deviceTag>.md`, so two devices never create the same name.
- Unknown frontmatter fields must be kept when saving, so future features and hand edits survive.

### 5.4 Sign-in (Microsoft)
- Free Azure app registration, set up once: personal Microsoft accounts, named **"Kompas"** (the OneDrive app folder takes this name). Turn on **"Allow public client flows"** (needed for device code sign-in). Add the PC app's web address as an SPA redirect.
- Web uses `@azure/msal-browser`. SPA refresh tokens expire after 24 hours, so MSAL renews silently in the background through the Microsoft sign-in session. In practice you'll only need to sign in again occasionally.
- Scopes: `Files.ReadWrite.AppFolder offline_access`.
- **Web (PC)**: standard sign-in redirect with PKCE (SPA platform in Azure).
- **iPhone (Expo Go)**: **device code sign-in**. The app shows a short code; you enter it at microsoft.com/devicelogin on any device. Reason: Expo Go's redirect address (`exp://<PC-IP>:8081`) changes with the network, which breaks the normal redirect sign-in.
- Tokens: `expo-secure-store` on the phone, `localStorage` on the web (acceptable for a personal app). Refresh tokens keep you signed in.

### 5.5 Local storage
- Each device keeps a full local copy of all files plus the sync state in a local database, so the app works offline and opens instantly.
- Native: `expo-sqlite`. Web: IndexedDB (via `idb`). Reason: GitHub Pages can't send the special headers `expo-sqlite` needs on the web.
- All app code uses one storage interface, never the database directly.

### 5.6 Sync engine (the core)
For each file the local store keeps: `driveItemId` (OneDrive's own ID for the file, which survives renames), `path`, `content`, `baseContent` (the last synced version), `remoteETag`, `remoteCTag` (changes only when content changes), `dirty` flag, `pendingRename` (new name or empty), `deleted` flag.

Files are matched between local and remote by `driveItemId`, **not by path**, so a rename on one device and an edit on the other merge cleanly: the content goes into the renamed file.

**Pull** (download):
1. Call Graph `delta` on the app folder and save the returned `deltaLink` for next time.
2. For each changed remote file:
   - If the local copy isn't dirty, download it and replace the local copy.
   - If the local copy is dirty and the remote also changed, it's a **conflict** (see below).
3. A remote deletion of a file that isn't dirty locally deletes it locally. If the file is dirty locally, it's a conflict.

**Push** (upload):
- Upload each dirty file by `driveItemId` with `If-Match: <remoteETag>`. On HTTP 412, fetch the item: if its `cTag` still matches `remoteCTag`, only the name changed remotely, so take the new name and eTag and retry. Otherwise the content changed, and it's a conflict.
- **Renames**: send `pendingRename` as a move (PATCH `name`). On a name clash, add `-2`, `-3`. If both devices renamed the same file differently, the name that reaches OneDrive first wins and the other device takes it (no text is at risk).
- New files are uploaded with "fail if it exists". On a name clash, rename with a suffix.
- Deleting a file deletes it in OneDrive, which puts it in the OneDrive recycle bin. That is the safety net.

**Conflicts**:
- Never drop text. Keep the remote version at the original path and save the local version as `<name> (conflict <device> <date>).md`. The conflict copy **gets a new `id`**, plus `conflictOf: <original id>` in its frontmatter.
- **Edit beats delete, in both directions**: if one device deletes a file and the other edits it, the edited version is kept (re-uploaded or restored locally) (builder's call).
- Show both on a Conflicts screen with three choices: keep mine, keep theirs, keep both.

**When sync runs**: on app start, when the app comes back to the foreground, about 3 seconds after the last edit, every 60 seconds while open, and on pull-to-refresh or a "Sync now" button.

**Testability**: the pull, push and conflict decisions are pure functions (state in, actions out) with unit tests. Graph calls sit behind a small client so tests can use a fake.

### 5.7 Screens (v1)
```
┌─────────────────────────┐
│ Inbox                ⟳  │  ← app opens here
│ ┌─────────────────────┐ │
│ │ Capture an idea…   ⏎│ │  ← focused on open
│ └─────────────────────┘ │
│ • idea text…   2m ago   │  swipe/menu: Make note · Delete
│ • idea text…   1h ago   │
├─────────────────────────┤
│  Inbox · Notes · ⚙       │  tabs
└─────────────────────────┘
```
- **Inbox**: the capture box is focused when the app opens. Press Enter to save. Below it is the list of captured ideas. Actions on an idea: open/edit, make it a note (moves it to `notes/` and sets type), delete.
- **Notes**: a list sorted by last updated, with a filter box that searches titles.
- **Note**: an editor (plain text input with Markdown) and an Edit/Preview toggle. Saves automatically.
- **Settings**: sign in/out, sync status, last sync time, number of conflicts with a link to the Conflicts screen.
- On a wide window (the PC), Notes shows the list and the note side by side.

## 6. Risks to check first (milestone M0)
1. **EAS Update with Expo Go**: publish a hello-world and open it on the iPhone with the PC off. If that fails, fall back to keeping the PC on and tell the owner.
2. Device code sign-in and a Graph call to the app folder from Expo Go.
3. A hello-world deployed to GitHub Pages, signing in with Microsoft from that address.

## 7. Milestones
- **M0** Project setup and the three checks above.
- **M1** Local-only notes and inbox on both devices (no sync yet).
- **M2** Microsoft sign-in, then pull and push sync with conflict handling and tests.
- **M3** Polish quick capture (opens focused, saving in one keystroke, list actions).
- **M4** Add a service worker (e.g. Workbox) so the PC app opens offline, publish it, install it as a desktop app, and check offline behaviour.
- **Later** Links and backlinks, tags, search, habits, projects. Each one gets its own short design.

## 8. Left to the builder
- Which Markdown renderer to use, as long as it works on both web and iOS.
- Visual styling, as long as it's clean, has dark mode, and respects safe areas.
- The ULID and YAML libraries.
- The exact sync timing values in 5.6.
