# Glass UI — verification (Task 6)

Branch `glass-ui`, 2026-12-07. This records what was checked, how, and what is left for the iPhone.

Status key: **PASS** checked and fine · **FIXED** found broken, fixed in this task · **ON IPHONE** needs a person
with the phone (Expo Go cannot be driven from the PC).

## Summary

| Area                                   | PC (web)                    | iPhone                          |
| -------------------------------------- | --------------------------- | ------------------------------- |
| Every screen, light and dark           | PASS (1 FIXED)              | Tasks 3–4 confirmed by the user |
| Reduce Transparency / Increase Contrast | unit tests PASS             | ON IPHONE                       |
| Reduce Motion                          | unit tests PASS             | ON IPHONE                       |
| Largest text size                      | unit tests PASS (new)       | ON IPHONE                       |
| Contrast numbers                       | FIXED (Dawn, Night)         | same tokens as PC               |
| Leaving the editor by tab still saves  | PASS                        | confirmed by the user in Task 3 |
| Offline still opens on PC              | FIXED, check after deploy   | —                               |

## Problems found and fixed

1. **The offline mode never switched on.** The service worker was registered in a `load` listener, but the app
   code can run after `load` has fired, so registration never happened. On the live site no service worker
   was registered. `app/_layout.tsx` now registers at once when the page has already loaded.
   - Verified: the build now attempts registration on every load. The built-in browser pane refuses service
     workers from a local server, so the full offline test runs on the live site after the next web deploy
     (see "After the next web deploy").
2. **Offline wallpapers.** The offline cache (`workbox-config.js`) skipped `.webp`, so offline the app would open
   on a plain colour. `.webp` is now cached: 8 wallpapers, about 135 kB. The build precaches 49 files, 4.32 MB.
3. **Dawn and Night: small text too faint on cards.** See Contrast. Cards on these two wallpapers are now more
   solid (`glass` per wallpaper in `src/ui/theme.ts`); Studio and Graphite are unchanged.
4. **PC, narrow note screen:** the Delete button touched the window edge (icon 6 px away). The web header gets a
   12 px margin now (`src/notes/NoteEditor.tsx`).

## Contrast numbers

Method: each wallpaper image is averaged into a 12 × 20 grid (an estimate of what the card blur sees), the card
fill is laid over every cell, and the worst cell counts. Title rows use the top 15 % of the image, without a
card. Target: 4.5:1 for normal text (WCAG AA); titles are large text (3:1) but pass 4.5 anyway.
[Probable] The grid is coarser than the real blur, so a small bright spot could be a little worse on a device.

Text on cards, worst cell, after the fix:

| Wallpaper | ink   | grey (mute) | link | red  | title | kicker |
| --------- | ----- | ----------- | ---- | ---- | ----- | ------ |
| Studio    | 15.3  | 4.60        | 5.05 | 4.89 | 14.3  | 7.47   |
| Dawn      | 15.2  | 4.58        | 5.02 | 4.86 | 8.82  | 5.44   |
| Night     | 13.0  | 6.42        | 4.69 | 5.01 | 15.3  | 11.3   |
| Graphite  | 12.9  | 6.36        | 4.64 | 4.96 | 10.4  | 6.61   |

(phone and PC images differ by under 0.15; the lower is shown.)

Before the fix: Dawn grey 2.99, link 3.29, red 3.18; Night link 2.53, red 2.71. Needed card opacity: Dawn 0.91,
Night 0.82; set to 0.92 and 0.84.

Other surfaces:

| Pair                                | Light | Dark  |
| ----------------------------------- | ----- | ----- |
| Text on the editor paper            | 16.1  | 15.7  |
| Grey text on the editor paper       | 4.84  | 7.74  |
| White on the blue button            | 5.57  | 4.70  |
| Grey on solid cards                 | 5.07  | 7.73  |
| Grey on solid cards, Increase Contrast | 9.12 | 11.2 |

**Not checked:** your own photos. Any picture can be used, so there is no fixed number; the photo gets a scrim
for the titles, but the cards use the normal glass. If a photo makes text hard to read, Reduce Transparency
makes the cards solid.

## PC screens (built-in browser, 1280 × 800 and 543 px wide)

- Inbox, Notes (with the editor beside the list), Settings, Conflicts, note screen — light and dark: PASS.
- Sidebar on wide, bottom tabs on narrow: PASS.
- Theme switch Light → Dark → Light updates the browser bar colour, page background and scrollbars: PASS.
- Conflicts with a real conflict: not seen (none on this device); the empty state is fine.

## Leaving the editor by tab still saves (PC)

New note, typed `# Save check` + a line, clicked Inbox at once (no wait), reloaded the whole page: the note
was in the list with the full text. The test note was then deleted. PASS.

## Accessibility settings and large text

- Unit tests: cards go solid with Reduce Transparency and with Increase Contrast; Increase Contrast swaps in
  the stronger grey and lines; Reduce Motion turns the press scale into a fade; the Edit / Preview and theme
  switches stack their options above 135 % text size (new tests for motion and text size). 250 tests pass.
- The PC browser here cannot fake the system switches, so the live check is on the iPhone.

## On the iPhone (Expo Go, test channel)

Settings app → Accessibility. Turn each one on, open Kompas, look, turn it off again.

- [ ] **Display & Text Size → Reduce Transparency:** wallpaper becomes a plain colour, cards solid white /
      dark grey, text readable.
- [ ] **Display & Text Size → Increase Contrast:** same as above, grey text darker, lines visible.
- [ ] **Motion → Reduce Motion:** pressing a button fades instead of shrinking; changing the wallpaper has no
      cross-fade.
- [ ] **Display & Text Size → Larger Text, slider all the way right** (turn on Larger Accessibility Sizes):
      Inbox, Notes, Settings and a note. Nothing cut off; the Auto / Light / Dark switch shows its options
      one under another; the note's Edit / Preview still fits in the top bar.
- [ ] **Dawn and Night wallpapers** (Settings → Choose backgrounds): cards look more solid than on Studio /
      Graphite; grey dates and blue "Make note" links read easily.
- [ ] Dark mode in each of the above.

## After the next web deploy (PC)

- [ ] Open https://samuell129.github.io/kompas/ once and wait a few seconds.
- [ ] Turn off Wi-Fi, reload: Kompas opens with its wallpaper, notes are there.
- [ ] Turn Wi-Fi back on.
