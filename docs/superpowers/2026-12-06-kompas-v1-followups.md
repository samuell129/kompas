# Kompas v1 — rulings, known limits, follow-ups

## Known limits
- Don't switch Microsoft accounts: sync is blocked after signing in with a different account, and there is no reset UI yet.
- After a deploy, an old open PC tab may fail to load a route until reloaded (service worker skipWaiting).
- Not yet tested against real services: Graph, MSAL redirect, EAS Update in Expo Go, SecureStore size, service worker + sign-in.

## Rulings made during the build
- Branch: main (brand-new repo, initial commit 0 = docs). Ruling: work on main — repo was just created for this project, nothing to protect — cost if wrong: none.
- | T1 | self | `create-expo-app .` in non-empty dir (docs, .git, .superpowers). Ruling: scaffold into temp subdir and move files in. |
- | T1 | self | "pin SDK to Expo Go on iPhone" not checkable by agent. Ruling: use SDK create-expo-app@latest gives (current Expo Go supports latest). Owner verifies at checkpoint. |
- | T1↔T2 | deployed URL → WEB_REDIRECT | Owner steps (GitHub repo, Pages, Expo account, Azure reg, device checks) need the owner. Ruling: implementers write scripts/config but do NOT run deploy/publish or create accounts; placeholders in src/config.ts; owner steps collected for a checkpoint after T12. Cost: M0 risk checks happen late. |
- | T1↔T12 | public/manifest.json listed in both | Ruling: created in T12 only. |
- | T8↔T9↔T10 | RemoteItem, errors, PullAction/PushAction | T9 table lacks (local deleted, remote deleted). Ruling: → deleteLocal. T9 updateMeta for dirty local must keep dirty content. |
- Task 2: Ruling: Azure registration + step 7 manual device check are owner steps → placeholders in src/config.ts, checkpoint after T12 — cost: sign-in untested against real Microsoft until then
- Ruling: Tasks 3+4 dispatched together (both pure src/model modules, disjoint files, mechanical) — one implementer, one review — cost if wrong: one larger review
- Tasks 3+4: Ruling: same-device same-second inbox name collision → handled by caller: Task 6 createIdea must pass inboxFileName result through uniqueName-style suffixing against existing local paths (carry into Task 6 dispatch). deviceTag comes from getDeviceTag (safe chars) — cost if wrong: an overwritten local idea
- Task 5: Ruling: Store interface lives in src/store/types.ts (not Store.ts) — Windows case collision with ./store module — cost: none; later tasks import from src/store
- Ruling (carry to Tasks 8/10): makeNote moves inbox→notes; GraphClient.rename must move by full path (PATCH name + parentReference.path under approot) when folder differs; engine passes local path, not only file name — cost if wrong: idea stays in inbox/ on server
- Ruling (carry to Task 10): sync engine also does read-modify-write concurrently with UI edits. Engine must, after each upload/download, re-read the record and only clear dirty / overwrite content if record.content still equals what it uploaded/compared (else keep dirty for next round) — cost if wrong: lost typing during sync
- Ruling (carry to Tasks 9/10): deletes are keyed on `deleted`, not `dirty` (deleteFile leaves dirty unchanged); rename to current server name must be tolerated as no-op
- Ruling (Task 7): app must use exactly ONE notes service instance (lock is per instance) — provided via context
- Ruling (carry to Tasks 9/10): engine must ignore delta deletions for driveItemIds it has no record of (incl. deleted folders) — decidePull(null, deleted) → noop
- Task 9: Ruling: same cTag + same eTag as local.remoteETag → noop regardless of path (fixes rename revert); updateMeta only when eTag differs
- Ruling (carry to Task 11): if saveBody fails because the record was deleted by sync (File not found), the editor must re-create the note with the typed body (new note in notes/) instead of looping 'Not saved' — edit beats delete
- Ruling: insert Task 10b (plan gap, found by Task 10 re-review): editor/service safety vs external changes —
- Task 12: BASE 0160f89. Ruling: steps 2-4 (deploy, install, offline check, git push) are owner-checkpoint steps; implementer builds + verifies sw.js generation locally only.
- Ruling: #4 two-window → fix with navigator.locks on web (small, protects "never lose text") — cost if wrong: minor complexity
- Ruling: fix wave also includes cheap daily-use minors: token-refresh offline mapping, ensure approot before first delta, interaction_required/consent_required → Unauthorized, capture refocus on app active, account-mismatch guard, SecureStore split into two keys

## Deferred minor findings
- Task 1: minor (deferred): jest/@types/jest/jest-expo in dependencies, should be devDependencies (package.json)
- Task 1: minor (deferred): AGENTS.md (template) says routes in src/app/, project uses app/ — could mislead agents
- Task 1: minor (deferred): eas.json minified one-liner
- Task 1: minor (deferred): jest config has no transformIgnorePatterns — watch when tests import RN modules
- Task 2: minor (deferred): device-code failure modes (declined vs expired) not distinguished — UI can't tell
- Task 2: minor (deferred): transient fetch/JSON errors during device-code poll abort sign-in
- Task 2: minor (deferred): refresh errors interaction_required/consent_required not mapped to Unauthorized
- Task 2: minor (deferred): localhost check misses 127.0.0.1
- Task 2: minor (deferred → carry to Task 11): call web auth init() early in app start so expo-router can't eat the redirect hash before handleRedirectPromise
- Task 2: minor (deferred): SecureStore item size (access+refresh in one item) — check on device
- Task 2: minor (deferred): save(t: any) untyped token response
- Task 2: minor (deferred): tiny residual refresh race — reload store inside doRefresh
- Task 3: minor (deferred): empty frontmatter block `---\n---` not detected → double frontmatter on save
- Task 3: minor (deferred): unknown `type` coerced to note; non-string id regenerated
- Task 3: minor (deferred): extras round-trip may change YAML form (comments, quoting, folding)
- Task 3: minor (deferred): default created uses UTC Z not local offset
- Task 4: minor (deferred): NFD misses ł ø đ ß; non-Latin → untitled
- Task 3: minor (deferred): extractTitle('#hashtag') → 'hashtag'
- Task 3/4: minor (deferred): no tests for CRLF frontmatter, body ---, empty frontmatter, scalar round-trip
- Task 5: minor (deferred): web store open failure cached forever (eager openDB) — getStore retry only works on native
- Task 5: minor (deferred): throwing subscriber makes put reject after write; skips later listeners
- Task 5: minor (deferred): getAll order differs per store — consumers must sort
- Task 5: minor (deferred): no copy-isolation contract test
- Task 5: minor (deferred): no native schema version (PRAGMA user_version)
- Task 6: minor (deferred): no-frontmatter inbox file saved as type note
- Task 6: minor (deferred): getDeviceTag concurrent first-call race; slight modulo bias
- Task 6: minor (deferred): test gaps — second rename before sync, saveBody on no-frontmatter / conflictOf, case-insensitive collision
- Task 6: minor (deferred): makeNote deleted-branch untested
- Task 7: minor (deferred): capture box autoFocus only on first mount — returning to Inbox tab doesn't refocus (anti-goal: capture speed)
- Task 7: minor (deferred): double rename on unmount (focus + effect cleanup)
- Task 7: minor (deferred): empty-list flash before first load
- Task 7: minor (deferred): tab icon `as any` casts
- Task 7: minor (deferred): no editor timing tests (debounce/flush/rename)
- Task 7: minor (deferred): saveBody failure during unmount not retried
- Task 7: minor (deferred): double Enter during createIdea → duplicate idea
- Task 7: minor (deferred): fix commit used "Claude Sonnet 5.5" co-author trailer
- Task 8: minor (deferred): no typed NotFound for getItem 404
- Task 8: minor (deferred): fake cannot model missing parentReference.path (covered by http tests instead)
- Task 8: minor (deferred): dead 'unreachable' throw; rename extra GET
- Task 8: minor (deferred): rename test has folder in same page (weaker than asked); approotFullPath decodes raw name; no test for literal '%' folder
- Task 9: minor (deferred): frontmatter regex duplicated in decide.ts rawId vs note.ts FRONTMATTER
- Task 10: minor (deferred): resolveConflict drops local pendingRename (new title only in conflict copy) — note for Conflicts screen
- Task 10: minor (deferred): pushNew + UI delete + Offline on remove → note resurrected (text kept)
- Task 10: minor (deferred): recycle-bin window on delete; two notes briefly sharing a path (accepted)
- Task 10: minor (deferred): full-scan-skipped record never revisited until next resync (no text loss)
- Task 10: minor (deferred): orphan graph.remove NotFound recorded as run error
- Task 10b: minor (deferred, covered by Task 11 conflicts count): no notice when conflict happens during unmount flush
- Task 10b: minor (deferred): idea deleted while editing comes back as note in notes/; copy-save result ignored in loop; test gaps
- Task 11: minor (deferred): refreshConflicts reparses all records each emit
- Task 11: minor (deferred): numeric frontmatter id breaks conflict pairing (no loss)
- Task 11: minor (deferred): switching Microsoft accounts not handled (old ids → NotFound → clean local notes deleted; text remains in old OneDrive) — tell owner: don't switch accounts
- Task 11: minor (deferred): Settings/Conflicts screens have no UI tests
- Task 12: minor (deferred, borderline): skipWaiting+clientsClaim + lazy route chunks → old open tab can fail to load a route chunk after a deploy (no data loss) — consider dropping skipWaiting
- Task 12: minor (deferred): source maps published; dead app/+html.tsx; icons not maskable

## Owner checklist
1. `npm run deploy:web` (builds, then publishes dist to gh-pages), then `git push` main.
2. Wait for Pages to update; open https://samuell129.github.io/kompas/ in Edge, hard refresh once (Ctrl+F5).
3. DevTools > Application: Manifest shows no errors; Service Workers shows sw.js activated, scope /kompas/.
4. Edge menu > Apps > Install Kompas; it opens in its own window.
5. Sign in, confirm sync works (Graph calls not cached: Network tab shows them hitting the network).
6. Turn Wi-Fi off, reopen installed app: it opens, notes readable and editable, status `offline`.
7. Turn Wi-Fi on: edits sync (status ok within ~3-60 s).
