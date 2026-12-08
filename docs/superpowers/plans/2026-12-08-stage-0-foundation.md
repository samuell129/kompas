# Stage 0 Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Kompas the data foundation the life screens need: field-by-field merge instead of conflict copies, fixed-path day and settings files that two devices can both create, shared settings in `.kompas/`, an in-memory index of every file, and the five-tab navigation that opens on a Home placeholder with the capture box.

**Architecture:** The merge is a pure function (`src/sync/merge.ts`) that the sync engine calls wherever it now makes a conflict copy, and also when two devices created the same fixed-path file (`days/…`, `.kompas/…`). Day files and shared settings are thin services over the existing store, written inside the store lock like `notesService`. A store-backed index parses frontmatter once per content change and feeds React through `useSyncExternalStore`. Navigation keeps Expo Router tabs: new routes for Home and the placeholders, the Inbox moves to its own route.

**Tech Stack:** Expo SDK 58, Expo Router, React Native Web, TypeScript, `yaml`, Jest (`jest-expo`), Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-08-kompas-life-screens-design.md` (sections 5, 8.0, 8.1 Day, 8.2, 9, 10 stage 0, 11 risks 1–2). This is the first of nine stage plans; each later stage gets its own plan.

## Global Constraints

- Expo SDK 58: before touching any Expo or Expo Router API, read `https://docs.expo.dev/versions/v58.0.0/` for it (AGENTS.md). Install nothing new; this stage needs no new package.
- Routes live in `app/`; non-route code in `src/` (this repo's layout).
- Files are Markdown with YAML frontmatter; the sync engine only syncs `.md`. Unknown frontmatter fields are always kept on save.
- Frontmatter common fields stay `id`, `type`, `created`, `updated`, `tags`.
- Day file path: `days/YYYY-MM-DD.md` (local date of the device). Settings path: `.kompas/settings.md`.
- A real conflict (same field changed on both sides to different values, or the body changed on both sides) keeps today's behaviour: a conflict copy on the Conflicts screen. Nothing the owner wrote may be lost.
- Phone tabs, in order: **Home, Ongoing, Areas, Collections, Calendar**. Kompas opens on Home.
- Readable code over clever code (the owner is learning React).
- Before declaring any task done: `npx jest`, `npx tsc --noEmit`, `npx expo lint` all pass (the owner runs `npx.cmd` in PowerShell; agents use the Bash tool).
- Areas are exactly Personal, Work, God and the collections exactly the eight on Home; both are shown by their pictures from `assets/home/`, never by colour dots.
- Interface language English; the owner's Czech content (journal questions, vitamins) stays Czech exactly as written in Task 5.

## Review Focus

1. **Both devices save the same file and only `updated` differs** (every `saveBody` stamps `updated`): must merge, never become a conflict. Test in Task 1.
2. **A day file created offline on both devices** (iPhone ticks before the PC's file arrives): one `days/2026-12-08.md`, no `-2`, both sides' fields kept. Tests in Task 3 (pull side and push side).
3. **A file with broken or missing frontmatter** on one side: no merge attempt, the old conflict-copy path. Test in Task 1.
4. **`type: day` or `type: settings` survives a save** (today `parseNote` turns every unknown type into `note`). Test in Task 1.
5. **Settings file missing or missing fields** (first start, or an older file): defaults fill every gap, nothing throws. Test in Task 5.

---

### Task 1: Keep any `type`, and the pure merge function

**Files:**
- Modify: `src/model/types.ts`, `src/model/note.ts:26-54`
- Create: `src/sync/merge.ts`
- Test: `tests/model/note.test.ts` (add), `tests/sync/merge.test.ts` (new)

**Interfaces:**
- Produces: `type NoteType = 'note' | 'idea' | 'day' | 'settings' | (string & {})`; `parseNote` keeps any non-empty string `type` (missing or non-string → `'note'`, as today).
- Produces: `mergeNote(base: string | null, local: string, remote: string): { ok: true; content: string } | { ok: false }` in `src/sync/merge.ts`. `base === null` means "no common version" (two files created separately) and behaves as an empty note with no fields and an empty body.

- [ ] **Step 1: Write the failing tests**

`tests/model/note.test.ts`, add:
```ts
test('parseNote keeps an unknown type such as day', () => {
  const p = parseNote('---\nid: a\ntype: day\n---\n');
  expect(p.type).toBe('day');
  expect(serializeNote(p)).toContain('type: day');
});
```

`tests/sync/merge.test.ts` (helper `fm(fields, body = '')` builds `---\n<yaml>---\n<body>` with `yaml.stringify`; `fields(text)` returns the parsed frontmatter object):
```ts
test('a field changed only locally and another only remotely: both kept', () => {
  const base = fm({ id: 'x', type: 'day', habits: {} });
  const local = fm({ id: 'x', type: 'day', habits: {}, weight: 80 });
  const remote = fm({ id: 'x', type: 'day', habits: {}, sleep: 7 });
  const r = mergeNote(base, local, remote);
  expect(r.ok).toBe(true);
  expect(fields(r.content)).toMatchObject({ weight: 80, sleep: 7 });
});
test('same field changed to the same value on both sides: ok', () => {/* weight 80 both → ok, weight 80 */});
test('same field changed to different values: not ok', () => {
  expect(mergeNote(fm({ id: 'x', w: 1 }), fm({ id: 'x', w: 2 }), fm({ id: 'x', w: 3 })).ok).toBe(false);
});
test('a field removed on one side and untouched on the other: removed', () => {});
test('list fields compare as one value', () => {
  // base items [a], local [a,b], remote [a,c] → not ok; local [a,b], remote [a] → ok, [a,b]
});
test('body changed on one side only: that body wins', () => {});
test('body changed on both sides: not ok', () => {});
test('only updated differs on both sides: ok, the later updated wins', () => {
  const base = fm({ id: 'x', updated: '2026-12-08T08:00:00.000Z' }, 'a');
  const local = fm({ id: 'x', updated: '2026-12-08T09:00:00.000Z' }, 'a');
  const remote = fm({ id: 'x', updated: '2026-12-08T10:00:00.000Z' }, 'a');
  expect(fields(mergeNote(base, local, remote).content).updated).toBe('2026-12-08T10:00:00.000Z');
});
test('no base: two new files with different ids and fields merge; remote id and created win', () => {
  const local = fm({ id: 'L', type: 'day', created: '2026-12-08T07:00:00.000Z', weight: 80 });
  const remote = fm({ id: 'R', type: 'day', created: '2026-12-08T06:00:00.000Z', sleep: 7 });
  const r = mergeNote(null, local, remote);
  expect(fields(r.content)).toMatchObject({ id: 'R', created: '2026-12-08T06:00:00.000Z', weight: 80, sleep: 7 });
});
test('no base: both set the same field differently: not ok', () => {});
test('either side without parseable frontmatter: not ok', () => {
  expect(mergeNote(null, 'plain text', fm({ id: 'R' })).ok).toBe(false);
});
test('tags merge like any other field', () => {});
```

- [ ] **Step 2: Run them to see them fail**

Run: `npx jest tests/sync/merge.test.ts tests/model/note.test.ts`
Expected: FAIL (`mergeNote` not found; `type` is `note`).

- [ ] **Step 3: Implement**

`parseNote`: `type: typeof d.type === 'string' && d.type ? d.type : 'note'`. Check callers that compare `type` (`grep -rn "\.type" src app`) still behave.

`mergeNote`: read each side's raw frontmatter object with the same `FRONTMATTER` regex and `yaml.parse` (a side whose frontmatter is missing, invalid or not an object → `{ ok: false }`; `base === null` → `{}` and body `''`). Then:
- `id`, `created`: remote's value if it has one, else local's (the file on OneDrive keeps its identity).
- `updated`: the later ISO string of local and remote.
- every other key in the union of the three objects: compare with `JSON.stringify` (absent = `undefined`). Equal on both sides → that value. Changed on one side only → that side's value (absent → key removed). Changed on both to the same value → it. Otherwise → `{ ok: false }`.
- body: equal → it; only one side differs from base → that side; else `{ ok: false }`.
- Output: `---\n${stringify(merged)}---\n${body}`, keys in remote's order, then local-only keys.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx jest tests/sync/merge.test.ts tests/model/note.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/model src/sync/merge.ts tests/model/note.test.ts tests/sync/merge.test.ts
git commit -m "feat(sync): field-by-field merge function; keep any note type"
```

---

### Task 2: Merge instead of a conflict copy in the sync engine

**Files:**
- Modify: `src/sync/syncUtil.ts:77-110` (`resolveConflict`)
- Test: `tests/sync/syncEngine.test.ts` (add a `describe('merge')` block, using the file's `setup()`/`device()` helpers)

**Interfaces:**
- Consumes: `mergeNote` (Task 1).
- Produces: `resolveConflict(ctx, cur, item, remoteText)` keeps its signature. New behaviour: when `cur.baseContent !== null` and `mergeNote(cur.baseContent, cur.content, remoteText).ok`, it writes one record `{ ...cur, path: item.path || cur.path, content: merged, baseContent: remoteText, remoteETag: item.eTag, remoteCTag: item.cTag, dirty: merged !== remoteText, pendingRename: null, deleted: false }`, pushes `cur.localId` onto `ctx.queue` when dirty, and makes no copy (`ctx.conflicts` unchanged). Otherwise exactly today's conflict copy.

- [ ] **Step 1: Write the failing tests**

A shared helper writes frontmatter directly: `setField(store, localId, key, value)` re-serializes the record with `extra[key] = value`, `updated = now`, `dirty: true` (inside `withStoreLock`).
```ts
it('A sets one field, B another, both offline: no conflict, both fields on both devices', async () => {
  const { A, B, aId, bId } = await shared();
  await setField(A.store, aId, 'weight', 80);
  await setField(B.store, bId, 'sleep', 7);
  expect((await A.sync()).conflicts).toBe(0);
  expect((await B.sync()).conflicts).toBe(0);
  await A.sync();
  for (const s of [A.store, B.store]) expect(parseNote((await one(s)).content).extra).toMatchObject({ weight: 80, sleep: 7 });
});
it('A edits the body, B sets a field: merged, no conflict', async () => {});
it('both set the same field differently: conflict copy as before', async () => {
  // expect conflicts === 1 and two live records on B, one with extra.conflictOf
});
it('merge found during push (412): merged text uploaded, no copy', async () => {
  // use wrap() so A's upload races B's: B pulls nothing, then uploadExisting fails with 412
  // (same pattern as the existing "10. PreconditionFailed with changed cTag" test, but different fields)
});
```
The existing test "both edit before syncing … conflict copy" must still pass unchanged (both sides changed the body).

- [ ] **Step 2: Run to see them fail**

Run: `npx jest tests/sync/syncEngine.test.ts -t merge`
Expected: FAIL (conflicts 1, copy created).

- [ ] **Step 3: Implement the merge branch in `resolveConflict`** (inside the store lock already; no Graph calls).

- [ ] **Step 4: Run the whole sync suite**

Run: `npx jest tests/sync`
Expected: PASS, including every existing test. If an existing test now merges where it expected a copy, read it: change it only if both sides really edited different fields, and say so in the commit message.

- [ ] **Step 5: Commit**

```bash
git add src/sync/syncUtil.ts tests/sync/syncEngine.test.ts
git commit -m "feat(sync): merge field by field before making a conflict copy"
```

---

### Task 3: Fixed-path files: two devices creating the same day or settings file

**Files:**
- Create: `src/model/paths.ts`
- Modify: `src/sync/syncPull.ts:70-85` (`writePull`, create case), `src/sync/syncPush.ts:93-139` (`pushNew`)
- Test: `tests/model/paths.test.ts` (new), `tests/sync/syncEngine.test.ts` (add `describe('fixed-path files')`)

**Interfaces:**
- Produces: `isFixedPath(path: string): boolean` — true for `days/YYYY-MM-DD.md` (four-two-two digits) and any `.kompas/<name>.md`, case-insensitive; false for everything else (`days/notes.md`, `notes/2026-12-08.md`).
- Produces (behaviour):
  - **Pull, create:** a remote item arrives whose path is fixed, and a live local record with the same path (case-insensitive) has `driveItemId === null`. If its text equals the remote text → today's adopt. Otherwise `mergeNote(null, local.content, text)`: ok → that record becomes `{ ...twin, driveItemId: item.id, content: merged, baseContent: text, remoteETag/CTag from item, dirty: merged !== text }`; not ok → the local text goes to a conflict copy (`resolveConflict` with `cur = { ...twin, driveItemId: item.id, baseContent: null }`) and the record takes the remote text. Never a second record with the same path.
  - **Push, uploadNew gets `NameConflict` on a fixed path:** download the existing item. If no local record owns its id → same merge-and-adopt as above (the uploaded result is the merged text, pushed by `pushContent` in the same run via `ctx.queue`). If another local record already owns it → merge this record's content into that record as a local edit (`mergeNote(null, this.content, other.content)`; ok → other gets `content: merged, dirty: true`, this record is removed; not ok → this record becomes a conflict copy of the other). Never `freePath`/`-2` for fixed paths.
  - Non-fixed paths: unchanged.

- [ ] **Step 1: Write the failing tests**

`tests/model/paths.test.ts`:
```ts
test.each([
  ['days/2026-12-08.md', true], ['Days/2026-12-08.MD', true], ['.kompas/settings.md', true],
  ['days/notes.md', false], ['notes/2026-12-08.md', false], ['days/2026-12-08-2.md', false],
])('isFixedPath(%s) = %s', (p, want) => expect(isFixedPath(p)).toBe(want));
```

`tests/sync/syncEngine.test.ts` (helper `createFixed(store, path, fields)` puts a new dirty record with `driveItemId: null`):
```ts
it('both devices create days/2026-12-08.md offline: one file, both fields, no -2', async () => {
  const { graph, A, B } = setup();
  await createFixed(A.store, 'days/2026-12-08.md', { type: 'day', weight: 80 });
  await createFixed(B.store, 'days/2026-12-08.md', { type: 'day', sleep: 7 });
  await A.sync(); await B.sync(); await A.sync();
  const files = await remote(graph);
  expect(files.map((f) => f.item.path)).toEqual(['days/2026-12-08.md']);
  for (const s of [A.store, B.store]) {
    const r = await one(s);
    expect(parseNote(r.content).extra).toMatchObject({ weight: 80, sleep: 7 });
    expect(r.dirty).toBe(false);
  }
});
it('same, but B pushes before pulling (NameConflict on upload): one file, both fields', async () => {
  // wrap B's graph so its delta returns no items the first time, forcing the push path
});
it('both create the day file with the same field set differently: one file plus one conflict copy', async () => {});
it('a normal note with a taken name still gets -2', async () => {/* existing behaviour, notes/ path */});
```

- [ ] **Step 2: Run to see them fail**

Run: `npx jest tests/model/paths.test.ts tests/sync/syncEngine.test.ts -t "fixed-path|isFixedPath"`
Expected: FAIL.

- [ ] **Step 3: Implement `isFixedPath`, then the pull branch, then the push branch** (store writes inside `withStoreLock`, Graph calls outside it, as the file's header comment requires).

- [ ] **Step 4: Run the sync suite**

Run: `npx jest tests/sync tests/model`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/model/paths.ts src/sync tests/model/paths.test.ts tests/sync/syncEngine.test.ts
git commit -m "feat(sync): day and settings files created on two devices merge into one"
```

---

### Task 4: Day files

**Files:**
- Create: `src/days/dates.ts`, `src/days/days.ts`
- Test: `tests/days/dates.test.ts`, `tests/days/days.test.ts`

**Interfaces:**
- Produces in `src/days/dates.ts`:
  - `dayKey(d: Date): string` → local `YYYY-MM-DD`.
  - `isoWeek(d: Date): number` → ISO 8601 week number.
  - `greeting(d: Date): string` → `Good night` (hour < 5), `Good morning` (< 12), `Good afternoon` (< 18), else `Good evening` (obsidian_glass's rule).
- Produces in `src/days/days.ts`:
  - `dayPath(key: string): string` → `days/${key}.md`.
  - `createDayService(store: Store, now?: () => Date)` returning:
    - `get(key: string): Promise<{ fields: Record<string, unknown>; body: string } | null>` (null when no live file).
    - `update(key: string, change: (fields: Record<string, unknown>) => Record<string, unknown>): Promise<void>` — inside `withStoreLock`: reads the live record at `dayPath(key)`; if none, creates it at exactly that path (never `uniqueName`) with `type: 'day'`, `id`, `created`, `updated`; applies `change` to the extra fields, stamps `updated`, `dirty: true`. A change that returns the same fields writes nothing.

- [ ] **Step 1: Write the failing tests**

```ts
// dates
test('dayKey uses the local date', () => expect(dayKey(new Date(2026, 11, 8, 23, 59))).toBe('2026-12-08'));
test.each([[new Date(2026, 11, 8), 50], [new Date(2027, 0, 1), 53], [new Date(2027, 0, 4), 1]])('isoWeek(%s) = %s', (d, w) => expect(isoWeek(d)).toBe(w));
test.each([[4, 'Good night'], [5, 'Good morning'], [12, 'Good afternoon'], [18, 'Good evening']])('greeting at %s h', (h, g) => expect(greeting(new Date(2026, 11, 8, h))).toBe(g));
// days
test('update creates days/2026-12-08.md with type day and the field', async () => {
  const store = createMemoryStore(); const days = createDayService(store, () => T0);
  await days.update('2026-12-08', (f) => ({ ...f, weight: 80 }));
  const [r] = (await store.getAll()).filter((x) => !x.deleted);
  expect(r.path).toBe('days/2026-12-08.md');
  expect(parseNote(r.content)).toMatchObject({ type: 'day', extra: { weight: 80 } });
  expect(r.dirty).toBe(true);
});
test('a second update edits the same file, keeping other fields', async () => {});
test('get returns null for a day with no file', async () => {});
test('an unchanged update writes nothing', async () => {/* subscribe counter stays 0 */});
```

- [ ] **Step 2: Run to see them fail** — `npx jest tests/days` → FAIL.
- [ ] **Step 3: Implement** both files.
- [ ] **Step 4: Run** — `npx jest tests/days` → PASS.
- [ ] **Step 5: Commit**

```bash
git add src/days tests/days
git commit -m "feat(days): day files at days/YYYY-MM-DD.md and date helpers"
```

---

### Task 5: Shared settings in `.kompas/settings.md`

**Files:**
- Create: `src/settings/sharedSettings.ts`
- Test: `tests/settings/sharedSettings.test.ts`

**Interfaces:**
- Produces:
```ts
export interface Habit { id: string; name: string; icon: string; color: string; howLabel?: string; retired?: boolean }
export interface JournalQuestion { id: string; text: string }
export interface Area { id: 'personal' | 'work' | 'god'; name: string; picture: string }
export interface Collection { id: string; name: string; picture: string }
export const AREAS: readonly Area[];           // fixed in code, not a setting
export const COLLECTIONS: readonly Collection[]; // fixed in code, not a setting
export const homePicture: (file: string) => number; // require() of assets/home/<file>, for <Image source>
export interface SharedSettings {
  name: string; habits: Habit[]; journalQuestions: JournalQuestion[]; vitamins: string[];
  verseTranslation: string; workoutWeeklyGoal: number;
}
export const SETTINGS_PATH = '.kompas/settings.md';
export const DEFAULT_SETTINGS: SharedSettings;
export function readSettings(fields: Record<string, unknown> | null): SharedSettings; // defaults fill every missing or wrongly-typed field
export function createSettingsService(store: Store, now?: () => Date): {
  get(): Promise<SharedSettings>;
  update(patch: Partial<SharedSettings>): Promise<void>; // fixed path, type 'settings', inside withStoreLock; writes only the patched keys
};
```
- Exact defaults (spec 8.0):
  - `name`: `''` (the greeting then shows no name).
  - `habits` (in order, `id` / `name` / `icon` / `color`): `workout` Work out 💪 #FF3B30; `bible` Bible 📖 #AF52DE, `howLabel: 'Text I read'`; `journal` Journal ✍️ #FF9500; `vitamins` Vitamins 💊 #FFCC00; `learn` Learn something new 🧠 #007AFF; `selfcare` Selfcare 💆 #FF2D55; `family` Quality time with family 👨‍👩‍👧 #34C759.
  - `journalQuestions` (id: text): `happened`: "Co se dnes stalo, stručně a fakticky:"; `felt`: "Jak jsem se dnes cítil a proč:"; `joy`: "Co mi udělalo radost nebo co bylo těžké:"; `grateful`: "Za co jsem vděčný:"; `learned`: "Co jsem se dnes naučil:"; `tomorrow`: "Co chci zítra udělat jinak nebo lépe:".
  - `vitamins`: Vitamin D, Omega 3, Psyllium, Zinek, Železo, Vitamin K, Ashwagandha, Kreatin, Magnesium.
  - `AREAS` (exactly three, matching Home; pictures, never colour dots): `personal` Personal PERSONAL.webp; `work` Work WORK.webp; `god` God BIBLE VERSES.svg.
  - `COLLECTIONS` (exactly eight, in this order): `food` Food FOOD.webp; `travel` Travel TRAVEL.webp; `entertainment` Entertainment ENTERTAINMENT.webp; `health` Health & Fitness HEALTH AND FITNESS.webp; `books` Books BOOKS.webp; `money` Money MONEY.webp; `tools` Tools TOOLS.webp; `interesting` Interesting INTERESTING.webp.
  - Pictures: copy every file of `C:\OTHER\claude project obsidian_glass\craft-anything\icons\vault\home` into `assets/home/` (same names). `homePicture` maps a file name to its `require`; a test checks that every AREAS and COLLECTIONS picture resolves.
  - `verseTranslation`: `'509'`. `workoutWeeklyGoal`: `0` (not set, as in obsidian_glass).
- Settings are stored as frontmatter keys of the same names, so two devices editing different settings merge (Task 2).

- [ ] **Step 1: Write the failing tests**

```ts
test('AREAS are exactly personal, work, god; COLLECTIONS are the eight in order', () => {
  expect(AREAS.map((a) => a.id)).toEqual(['personal', 'work', 'god']);
  expect(COLLECTIONS.map((c) => c.id)).toEqual(['food', 'travel', 'entertainment', 'health', 'books', 'money', 'tools', 'interesting']);
  for (const x of [...AREAS, ...COLLECTIONS]) expect(homePicture(x.picture)).toBeTruthy();
});
test('no file: defaults, 7 habits in order, 6 questions', () => {
  const s = readSettings(null);
  expect(s.habits.map((h) => h.id)).toEqual(['workout', 'bible', 'journal', 'vitamins', 'learn', 'selfcare', 'family']);
  expect(s.journalQuestions).toHaveLength(6);
  expect(s.verseTranslation).toBe('509');
});
test('a file with only name keeps the defaults for the rest', () => {});
test('a wrongly-typed field (habits: "x") falls back to the default', () => {});
test('update writes .kompas/settings.md with type settings and only the patched key', async () => {
  // after update({ name: 'Sam' }): path, type, extra.name === 'Sam', extra has no habits key
});
test('get after update returns the patched value', async () => {});
```

- [ ] **Step 2: Run to see them fail** — `npx jest tests/settings` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — `npx jest tests/settings` → PASS.
- [ ] **Step 5: Commit**

```bash
git add src/settings tests/settings assets/home
git commit -m "feat(settings): shared settings in .kompas/settings.md with the owner's defaults"
```

---

### Task 6: In-memory index

**Files:**
- Create: `src/data/fileIndex.ts`, `src/data/useIndex.ts`
- Modify: `src/notes/NotesContext.tsx` (add `index`, `days`, `settings` to the context)
- Test: `tests/data/fileIndex.test.ts`

**Interfaces:**
- Produces in `src/data/fileIndex.ts`:
```ts
export interface IndexEntry {
  localId: string; path: string; folder: string; // folder = path up to the last '/', '' for the root
  type: string; fields: Record<string, unknown>; // the whole parsed frontmatter, id/type/created/updated/tags included
  body: string;
}
export function createFileIndex(store: Store): {
  ready(): Promise<void>;                     // first full load done
  all(): IndexEntry[];                        // live records only (not deleted), stable array until a change
  inFolder(folder: string): IndexEntry[];     // exact folder, case-insensitive
  byPath(path: string): IndexEntry | undefined;
  subscribe(listener: () => void): () => void; // fires after the index changed
  version(): number;                           // increments on every change (for useSyncExternalStore)
};
```
  Re-parse only records whose `content` string changed since the last load (cache keyed by `localId`); a store event re-reads `store.getAll()` and notifies only if something changed.
- Produces in `src/data/useIndex.ts`: `useIndex<T>(select: (ix) => T): T` (via `useSyncExternalStore` on `subscribe` / `version`; `select` runs on each version).
- `NotesContextValue` gains `index`, `days` (Task 4) and `settings` (Task 5), all optional in the `value` prop: when missing (tests), `NotesProvider` creates them from `store`. Hooks: `useFileIndex()`, `useDays()`, `useSettings()`, plus `useSharedSettings(): SharedSettings` that reads `.kompas/settings.md` through the index.

- [ ] **Step 1: Write the failing tests**

```ts
test('lists live records with parsed fields; skips deleted', async () => {});
test('inFolder("days") returns only day files', async () => {});
test('a put updates the index and notifies once', async () => {});
test('an unchanged put (same content) does not notify', async () => {});
test('3000 records load in under 1500 ms', async () => {
  // risk 2 in the spec; generate 3000 day-like files in a memory store, time ready()
});
```

- [ ] **Step 2: Run to see them fail** — `npx jest tests/data` → FAIL.
- [ ] **Step 3: Implement** the index, the hook and the context additions.
- [ ] **Step 4: Run everything** — `npx jest` → PASS (existing UI tests pass `value={{ store, service }}` and must keep working).
- [ ] **Step 5: Commit**

```bash
git add src/data src/notes/NotesContext.tsx tests/data
git commit -m "feat(data): in-memory index of every file, shared through NotesContext"
```

---

### Task 7: Five-tab navigation opening on a Home placeholder

**Files:**
- Move: `app/(tabs)/index.tsx` → `app/(tabs)/inbox.tsx` (Inbox screen unchanged)
- Create: `app/(tabs)/index.tsx` (Home), `app/(tabs)/ongoing.tsx`, `app/(tabs)/areas.tsx`, `app/(tabs)/collections.tsx`, `app/(tabs)/calendar.tsx`, `src/ui/ComingLater.tsx`, `src/ui/CaptureBox.tsx`
- Modify: `app/(tabs)/_layout.web.tsx`, `app/(tabs)/_layout.tsx`, `src/ui/GlassTabBar.tsx`, `app/(tabs)/settings.tsx` (a "Your name" field)
- Test: `tests/ui/inbox.test.tsx` (import path only), `tests/ui/home.test.tsx` (new), `tests/ui/tabBar.test.tsx` (new)

**Interfaces:**
- Consumes: `createIdea` (notesService), `useSharedSettings`, `useSettings().update`, `dayKey`, `isoWeek`, `greeting` (Task 4), `useNotes('inbox')` for the Inbox count.
- Produces:
  - `CaptureBox({ autoFocus }: { autoFocus?: boolean })`: placeholder `Capture a thought, task or event…`; Enter saves with `createIdea` and clears; whitespace is ignored; focuses when its screen gains focus and when the app returns to the foreground (same hooks as the Inbox: `useFocusEffect`, `useFocusOnActive`).
  - Home (`index`): `TabScreen` with kicker `<Weekday> <day> <Month> · Week <n>` and title `<greeting>, <name>.` (no name → `<greeting>.`); `CaptureBox autoFocus`; on narrow windows (`width < SIDEBAR_MIN_WIDTH`) a row of round buttons: Inbox (with the number of ideas when > 0), Notes, Settings, each `router.push` to its tab. Nothing else in Stage 0.
  - `ComingLater({ title, stage }: { title: string; stage: string })`: `TabScreen` with the title and one glass card: `Coming in stage <stage>.` Ongoing → `2`, Areas → `4`, Collections → `7`, Calendar → `3`.
  - Web tabs, sidebar order (wide): Home, Inbox, Calendar, Ongoing, Areas, Collections, Notes, Settings. Bottom bar (narrow): only `PHONE_TABS = ['index', 'ongoing', 'areas', 'collections', 'calendar']`, titled Home, Ongoing, Areas, Collections, Calendar. Icons: SF / Material names `house`/`home`, `checkmark.circle`/`task_alt`, `square.grid.2x2`/`grid_view`, `square.stack.3d.up`/`layers`, `calendar`/`calendar_month` (the craft-anything glyphs come in stage 1's restyle).
  - Native tabs (Expo Go backup): Home, Inbox, Notes, Settings.
  - Settings: a "Your name" text field (saves on blur through `useSettings().update({ name })`).

- [ ] **Step 1: Read the docs** for `Tabs` hidden routes and the `href` option in Expo Router for SDK 58 (`https://docs.expo.dev/router/advanced/tabs/`), and `NativeTabs` triggers.

- [ ] **Step 2: Write the failing tests**

```ts
// home.test.tsx (mock expo-router like inbox.test.tsx; fix the clock with jest.useFakeTimers().setSystemTime(new Date(2026, 11, 8, 8, 26)))
test('greets with the shared name and shows the week', async () => {
  // settings file with name Sam in the store → 'Good morning, Sam.' and 'Tuesday 8 December · Week 50'
});
test('without a name the greeting has no comma', async () => {/* 'Good morning.' */});
test('Enter in the capture box saves an idea to the Inbox and clears the box', async () => {});
// tabBar.test.tsx: render GlassTabBar with a fake state of all 8 routes
test('narrow bar shows exactly Home, Ongoing, Areas, Collections, Calendar', () => {});
test('wide sidebar shows all eight in order', () => {});
```
Update `tests/ui/inbox.test.tsx` to import `../../app/(tabs)/inbox`.

- [ ] **Step 3: Run to see them fail** — `npx jest tests/ui` → FAIL.
- [ ] **Step 4: Implement** the routes, components, tab bar filter and the Settings field.
- [ ] **Step 5: Run all checks**

Run: `npx jest && npx tsc --noEmit && npx expo lint`
Expected: all pass.

- [ ] **Step 6: Commit**

```bash
git add app src/ui tests/ui
git commit -m "feat(nav): open on Home with the capture box; phone tabs Home, Ongoing, Areas, Collections, Calendar"
```

---

### Task 8: Check on the PC and the iPhone

**Files:**
- Create: `docs/superpowers/2026-12-08-stage-0-check.md`

- [ ] **Step 1: Run the web app locally** (`npx expo start --web`, port 8081) and check in the browser pane at 1440×900 and 390×844: opens on Home; the capture box has focus; Enter puts the idea in the Inbox; the bottom bar shows the five tabs; placeholders say their stage; the sidebar shows eight items.
- [ ] **Step 2: Settings name:** set "Your name"; Home greets with it after reload.
- [ ] **Step 3: Write the check doc** with what was verified, and the owner's checklist for the real devices after a deploy (deploy only with the owner's go-ahead): set the name on the PC, sync, see it on the iPhone; capture on the iPhone Home, see it in the PC Inbox; the five tabs on the iPhone. Record that spec risk 1 (merge on day files on two real devices) is covered by the Task 3 tests now and gets its real-device check in stage 1, when habits can be ticked.
- [ ] **Step 4: Commit**

```bash
git add docs/superpowers/2026-12-08-stage-0-check.md
git commit -m "docs: stage 0 check"
```
