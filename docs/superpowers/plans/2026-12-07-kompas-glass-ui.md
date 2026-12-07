# Kompas glass UI: design and plan

Written 2026-12-07. **Status: planned, not built.**

**Goal:** give Kompas (Expo, iPhone + PC web) the look and feel of the earlier project in
`C:\OTHER\claude project obsidian_glass`: a soft wallpaper behind the app, frosted-glass cards, one blue
accent, big tight headings, quiet everything else.

**Source of the design:**
- `obsidian_glass/public/css/app.css` and `glass.css`: the tokens and rules;
- `craft-anything/02 DESIGN.md`: a summary of those rules;
- `craft-anything/screenshots/`: 60 screenshots (iPhone and PC, light and dark);
- `public/wall/`: the wallpapers (only the plain `dawn`, `studio` and `night` are used);
- `public/icons/kompas.svg`: the compass app icon.

**Not in scope:** the old app's features (habits, calendar, tasks, projects, money and the rest). This plan
changes how the existing Kompas screens look and feel, not what the app does:
- Inbox
- Notes
- Note editor
- Settings
- Conflicts

---

## 1. The hard facts first

1. **The CSS cannot be reused as is.** [Certain]
   - The old design is web CSS: `backdrop-filter`, `color-mix()`, `@media (prefers-*)`.
   - Kompas is React Native. Only the *values* transfer (colours, radii, sizes, timings); every component is
     rebuilt.
   - On the PC (web export) the same React Native components render as web, so one implementation serves both.
2. **On iPhone (iOS 26) the system already draws Liquid Glass.** [Certain, Expo SDK 58 docs]
   - Native tabs and the native header get Liquid Glass from iOS itself.
   - Copying the old app's own CSS glass tab bar and header would fight the system's.
   - Plan: the system draws the chrome (tab bar, header); Kompas draws the cards.
3. **Blur is expensive in scrolling lists on a phone.** [Probable]
   - The old app blurred every card. That was cheap for a few dashboard cards in Safari.
   - A blur view per row in a long `FlatList` on an iPhone is not.
   - Plan:
     - real blur only for a few large, mostly still surfaces;
     - list rows are translucent fills with no blur of their own, inside one glass card;
     - a spike (Task 0) measures this before anything else is built.
4. **The note editor must not be see-through.** [Certain]
   - Text typed over moving wallpaper is tiring to read.
   - The old app already learned this: its file viewer is "nearly solid, the glass only at the edges"
     (`glass.css` line 229).
   - The editor gets a near-opaque "paper" surface.
5. **Decided 2026-12-07: no wave wallpapers.**
   - `waves-light.svg` and `waves-dark.svg` wrap embedded photos of unknown origin, and the repo and site are
     public.
   - Kompas ships only plain, hand-written vector wallpapers (section 3, Wallpapers), and the user picks one
     for light and one for dark in Settings.
6. **We just hit the iOS 26 transparent-header problem.**
   - In SDK 58 the header is see-through by default on iOS 26; the note screen's toolbar slid under it until
     `headerTransparent: false`.
   - A wallpaper look wants that see-through header back. Then every screen must start its content below
     the header:
     - scrolling screens: `contentInsetAdjustmentBehavior="automatic"`;
     - the editor: `useHeaderHeight()` padding.
   - Each of the 5 screens gets checked on the iPhone for this (Task 6).

## 2. What to keep from the old design, and what to do better

**Keep:**
- Wallpaper plus frosted cards.
- Card radius 22, padding 22 (phone 16).
- Fully rounded buttons and chips.
- One blue accent (`#0066cc` light / `#0071e3` dark fill; `#2997ff` for links in dark).
- Big tight titles: weight 700, letter-spacing −3%.
- Muted secondary text.
- Round check style.
- Press feedback: scale 0.96–0.97.
- No motion on frequent actions.
- Every fallback: Reduce Transparency and Increase Contrast give solid cards; Reduce Motion gives fades.
- Text follows the system size (Dynamic Type).
- The compass app icon.

**Do better:** these are problems visible in the screenshots.

| Old problem | Better |
| --- | --- |
| Phone screens open with a "Back" pill, then breadcrumb pills, then the title: about 400 px before any content (`12-note.png`) | Native header with back swipe; no breadcrumb pills on the phone |
| Segmented control wraps onto 2 lines at large text ("Done" alone on line 2) | Segmented controls of max 3 short options; at large text sizes switch to a menu |
| Home: 4 round icon buttons in a row at the top right | One `…` menu or the tab bar; icons only where the meaning is obvious |
| Mixed fonts: Inbox clip titles render in a serif bold | System font only (SF Pro / Segoe UI Variable) |
| Grey text on glass over dark wallpaper bands drops below readable contrast | Glass opacity sized for 4.5:1 body text on the *darkest* wallpaper band; checked, not assumed (Task 6) |
| Habit/clock dashboard look | Not ported: Kompas is capture-first, so the first screen is the capture box |

## 3. The design

### Tokens: `src/ui/theme.ts`

| Token | Light | Dark |
| --- | --- | --- |
| `wallColor` (behind the wallpaper) | `#f0eeea` | `#18191b` |
| `glass` (card) | `rgba(255,255,255,0.62)` | `rgba(18,24,38,0.5)` |
| `glass2` (inner surface, chip) | `rgba(255,255,255,0.5)` | `rgba(255,255,255,0.07)` |
| `edge` (1 px inner highlight) | `rgba(255,255,255,0.7)` | `rgba(255,255,255,0.14)` |
| `paper` (editor) | `rgba(250,250,252,0.96)` | `rgba(28,28,30,0.96)` |
| `solidCard` (fallback) | `#ffffff` | `#1c1c1e` |
| `ink` / `mute` | `#1d1d1f` / `#6e6e73` | `#f5f5f7` / `#a9afbb` |
| `onWall` / `onWall2` (titles on wallpaper) | `#10223d` / `#2c4563` | `#ffffff` / `#d5deec` |
| `fill` (primary button, selection) | `#0066cc` | `#0071e3` |
| `link` | `#0066cc` | `#2997ff` |
| `danger` | `#d70015` | `#ff6961` |
| `field` (input) | `rgba(255,255,255,0.55)` | `rgba(255,255,255,0.08)` |
| `line` | `rgba(0,0,0,0.08)` | `rgba(255,255,255,0.09)` |

The Increase Contrast values come from `app.css` lines 17–22.

**Other values:**
- **Radii:** card 22; inner 14; field 11; pill 999.
- **Spacing:** 4 / 8 / 12 / 16 / 22.
- **Type** (system font, sizes scale with Dynamic Type):
  - large title 34/700/−0.03em;
  - section 20/700/−0.02em;
  - body 16/1.45;
  - small 13.
- **Motion:**
  - press: scale 0.97, 120 ms ease-out;
  - sheets: 240 ms;
  - nothing on typing, ticking or tab switches;
  - Reduce Motion: opacity only.

**Theme mode** (new, from the old app's `theme.js`):
- Auto / Light / Dark in Settings, saved on the device.
- Auto follows the system.

### Wallpapers: a light one and a dark one, chosen in Settings

**The choices:**

| Id | Mode | Source | Title colours on it (`onWall` / `onWall2`) |
| --- | --- | --- | --- |
| `dawn` | light | `obsidian_glass/public/wall/dawn.svg` (sky gradient, soft hills) | `#10223d` / `#2c4563` |
| `studio` | light | `obsidian_glass/public/wall/studio.svg` (soft top light, fine grain) | `#1d1d1f` / `#4a4a4f` |
| `plain-light` | light | none: solid `#f0eeea` | `#1d1d1f` / `#6e6e73` |
| `night` | dark | `obsidian_glass/public/wall/night.svg` (navy to warm horizon) | `#ffffff` / `#d5deec` |
| `graphite` | dark | new in Task 0: a quiet charcoal gradient written as plain SVG | `#ffffff` / `#c9ced8` |
| `plain-dark` | dark | none: solid `#18191b` | `#f5f5f7` / `#a9afbb` |

The title colours in this table are starting values. The contrast check in Task 6 may change them, and
each wallpaper keeps its own pair.

**Defaults:** `studio` for light, `graphite` for dark (the owner's choice after the Task 0 spike, 2026-12-07).
The other four stay as choices in Settings.

**Your own photos** (added 2026-12-07 at the owner's request):
- Under "Choose backgrounds", each row ends with a "+ Photo" tile that opens the photo library
  (`expo-image-picker`, in Expo Go). The picked photo becomes that mode's background (`custom-light` /
  `custom-dark`); its thumbnail joins the row, with "Remove your … photo" below.
- One photo per mode, kept **on this device only**: the iPhone copies it into the app's documents folder
  (`expo-file-system`); the PC scales it to at most 2560 px, JPEG 0.85, and keeps it in IndexedDB. Never
  uploaded, never in the repo.
- Any photo gets a light or dark wash (`scrim`) and fixed title colours, because its brightness is unknown.
- A missing photo falls back to the default wallpaper.

**Settings → Appearance:**
- Theme: Auto / Light / Dark.
- **Choose backgrounds → Light background:** a row of 3 thumbnails (rounded 14, 64×96, the selected one ringed
  in `fill`), then your photo if set, then "+ Photo".
- **Dark background:** the same for dark.
- Tapping a thumbnail applies it at once. On the PC a light thumbnail can be picked while the PC shows dark;
  each mode keeps its own choice.
- Each thumbnail has an accessibility label ("Dawn, light background, selected").

**Storage:**
- The choice is saved **per device**, in the local store's meta, next to the theme mode. It is not synced:
  the PC and the iPhone can differ, and nothing about looks goes into the notes or OneDrive.
- An unknown saved id falls back to the default (a later version may remove a wallpaper).

**Rendering:**
- The SVGs use SVG filters (blur, grain). iOS image views don't render SVG filters reliably. [Probable]
- So `scripts/render-walls.mjs` renders each SVG once to WebP in two sizes, phone (1290×2796) and PC
  (2560×1600), and commits the images to `assets/walls/`.
- The phone uses the WebP. The PC web uses the WebP as a CSS background (`fixed`, `cover`).
- The plain choices draw no image at all.
- With Reduce Transparency or Increase Contrast on, any wallpaper is replaced by its plain colour, and cards
  are solid.

### Building blocks: `src/ui/`

| Component | What it is |
| --- | --- |
| `Wallpaper` | Full-screen background behind tabs and stack, showing the chosen light or dark wallpaper (see Wallpapers). Phone: `expo-image` with the pre-rendered WebP. Web: CSS background, `fixed`, `cover`. A short cross-fade (200 ms; none with Reduce Motion) when the wallpaper or the theme changes. |
| `GlassCard` | `expo-blur` `BlurView` (in Expo Go [Certain]) plus a `glass` tint, `edge` inner line, radius 22. Falls back to `solidCard` when Reduce Transparency is on (`AccessibilityInfo.isReduceTransparencyEnabled`, iOS) or when the Task 0 spike says blur is too slow for that place. |
| `Surface` | Same look without blur (`glass2` fill + edge). Used for rows and chips *inside* a GlassCard. |
| `Paper` | The editor's near-opaque surface. |
| `Button` | Variants `primary` (fill, white text), `secondary` (glass2), `danger` (red text); heights 44 (phone minimum touch target) / 38 web; fully rounded; press scale. |
| `Chip`, `Segmented`, `TextField`, `ListRow` | As in `app.css`; ListRow min height 48; TextField focus ring 3 px at 25 % blue. |
| `useReducedTransparency()`, `useReducedMotion()` | Hooks with live updates (`reduceTransparencyChanged`); on web, `matchMedia` (react-native-web support unconfirmed: verify in Task 0). |

### Navigation chrome

**iPhone:**
- Expo Router native tabs (`expo-router/native-tabs`, SDK 58): Liquid Glass tab bar drawn by iOS.
- The tabs are Inbox, Notes, Settings.
- Icons: SF Symbols with filled selected state (`tray` / `tray.fill`, `doc.text` / `doc.text.fill`,
  `gearshape` / `gearshape.fill`).
- Stack header: transparent, with system blur.

**PC (web, at least 861 px wide):**
- A floating glass sidebar, as on the old PC app:
  - 232 px wide;
  - 14 px from the window edges;
  - radius 22;
  - the selected item is a blue pill with white text.
- The compass logo and "Kompas" at the top; the theme switch beside it.
- Native tabs on web are only "a basic implementation", so the PC uses a custom layout (`expo-router/ui`
  tabs, or the Tabs navigator with a custom tab bar). Which of the two is decided in Task 3.

**Phone web and narrow windows:** the bottom tab bar, glass.

### Screens

**Inbox:**
- Header area on the wallpaper:
  - date line (`onWall2`, 15/600), e.g. "Monday 7 December";
  - large title "Inbox" (`onWall`).
- The capture box is a GlassCard with a large multiline field and a primary "Save" button that appears once
  there is text.
- The ideas list is one GlassCard. Each row shows:
  - the idea's first line;
  - its relative time (`mute`);
  - two quiet actions: "Make note" and Delete (a trash icon with confirm, as now).
- Empty state: a round blue-tinted icon and "Nothing captured yet — type above." (old `ib-empty`).

**Notes:**
- Large title "Notes".
- A search field (glass2) and a round primary `+` button.
- The list is one GlassCard of rows: title plus updated date.
- Wide layout (at least 768 px): list card on the left, the editor's Paper on the right, as now.

**Note editor:**
- Paper surface, edge to edge on the phone; a card on the PC.
- The Edit / Preview segmented control and Delete live in the header (right side), not in a row under it.
  This frees a full line on the phone and fixes the clash with the status bar for good.
- Markdown preview styled with the tokens: headings in the type scale, links in `link`, code on `glass2`.
- "Not saved" and the conflict notice show as a small glass banner under the header.

**Settings:** grouped GlassCards:
- Account: Sign in / Sign out, as now;
- Sync: status, last sync, Sync now;
- Appearance:
  - Theme: Auto / Light / Dark;
  - Light background: 3 thumbnails;
  - Dark background: 3 thumbnails (see Wallpapers);
- About: version.

**Conflicts:** a GlassCard per conflict, with "Keep this" / "Keep other" as Segmented-style buttons.

**App icon and web:** use `kompas.svg` as the master for:
- the app icon;
- the favicon;
- the PWA icons (192 and 512);
- the splash screen.

The manifest's `theme_color` / `background_color` become the wall colours.

---

## 4. What can go wrong, and what we do about it

| Risk | Likelihood | Guard |
| --- | --- | --- |
| Scrolling stutters on iPhone with many blurs | Probable | Task 0 spike with 100 rows; blur only on cards, rows are plain fills; go/no-go before Task 2 |
| Text unreadable over the wallpaper's dark bands | Probable | Contrast check on screenshots of the darkest band in both themes; titles on wallpaper get the old text-shadow in dark; raise glass opacity if under 4.5:1 |
| Content slides under the see-through iOS 26 header again | Probable | Content-inset rule for every screen; Task 6 checklist screenshot of each screen on iPhone |
| Liquid Glass tab bar plus our glass cards look like "glass on glass" mud | Possible | Cards sit lower in contrast than the bar; spike screenshot decides the card opacity |
| Native tabs behave differently from today's JS tabs (focus events used by `useFocusOnActive`, editor flush on blur) | Possible | Keep the existing tests; manual check that leaving the editor via a tab still saves |
| Web build: `BlurView` on web is listed as supported but its method is undocumented | Possible | Spike checks it in Edge; else use a web-only `backdropFilter` style |
| Wallpaper licence (public repo and site) | Resolved | Only plain, hand-written vector wallpapers ship; the wave photos are dropped |
| SVG blur and grain filters don't render on the iPhone | Probable | Pre-render every wallpaper to WebP (`scripts/render-walls.mjs`); never load the SVG at runtime |
| One wallpaper makes titles unreadable (e.g. Night's bright horizon behind a title) | Possible | Per-wallpaper title colours; contrast check of every wallpaper × screen in Task 6 |
| App gets heavier with 4 images × 2 sizes | Certain, small | WebP at quality 80, expected under 150 KB each; only the chosen image loads at runtime; on the PC the service worker caches it after first use instead of precaching all |
| Large text sizes break layouts (wrapping pills, clipped titles) | Probable | Test at the largest Dynamic Type size and 200 % browser zoom (Task 6) |
| Old service worker serves old CSS/JS after the redesign deploy | Known | Deploys keep old chunks (`gh-pages --add`); hard refresh noted in release notes |
| Scope creep into the old app's dashboards | Likely | Out of scope; new screens are a separate plan |

## 5. Tasks

Each task: tests where logic exists, then `npx tsc --noEmit`, `npx expo lint`, `npx jest`; publish to the
phone (`npm run publish:phone`) and web (`npm run deploy:web`) only after the user has looked at it.

0. **Spike (throwaway, about 1 hour).**
   - On one temporary screen: wallpaper, one GlassCard, 100 glass rows, native tabs.
   - Check scroll smoothness on the iPhone in Expo Go.
   - Check web in Edge, and Reduce Transparency on.
   - Draw the `graphite` SVG.
   - Write `scripts/render-walls.mjs` and render all four wallpapers.
   - Take screenshots on each of the 4 wallpapers, in light and dark, for the contrast check.
   - **Gate:** the user looks at the screenshots and confirms the direction and the six choices. Done 2026-12-07: defaults Studio (light) and Graphite (dark); the owner reported the 100-row list scrolls smoothly on the iPhone. Task 0 passed.
1. **Tokens, theme mode and wallpaper choice.** Done 2026-12-07 (branch `glass-ui`); pulled forward from
   Tasks 2 and 4: the `Wallpaper` behind the navigator and Settings → Appearance with "Choose backgrounds" and
   your own photos.
   - `src/ui/theme.ts` replaces `useTheme`.
   - Theme mode and the light and dark wallpaper ids are saved per device in the store's meta.
   - Tests:
     - mode resolution;
     - an unknown wallpaper id falls back to the default;
     - Reduce Transparency picks the plain colour;
     - per-wallpaper title colours;
     - contrast-mode values.
2. **Building blocks:** (done 2026-12-07: `src/ui/glass.tsx`, `src/ui/controls.tsx`, Wallpaper in Task 1) Wallpaper, GlassCard, Surface, Paper, Button, Chip, Segmented, TextField, ListRow and
   the two accessibility hooks.
3. **Navigation:** (done 2026-12-07: native tabs `app/(tabs)/_layout.tsx`, web `_layout.web.tsx` + `src/ui/GlassTabBar.tsx`, large titles `src/ui/TabScreen.tsx`; PC wallpaper is a window-pinned CSS background)
   - native tabs on iOS;
   - glass sidebar on wide web, bottom tabs on narrow web;
   - transparent header with the content-inset rule.
4. **Screens:** (done 2026-12-07: Inbox, Notes, editor toolbar in the header, Settings in grouped cards, Conflicts as cards) Inbox, Notes (incl. wide layout), Note editor (toolbar into the header), Settings
   (incl. Appearance with theme mode and the two wallpaper pickers), Conflicts.
5. **App icon, favicon, PWA icons, splash, manifest colours** (done 2026-12-07: icons on main; manifest, theme-color, page background and splash use the Studio / Graphite wall colours; the PC browser bar follows the chosen theme via src/ui/browserChrome.ts) from `kompas.svg`.
6. **Verification** (done 2026-12-07 on PC; iPhone list and post-deploy offline check open in the check doc) (writes `docs/superpowers/2026-12-07-glass-ui-check.md` with the screenshots list):
   - every screen on iPhone and PC, in light and dark;
   - Reduce Transparency, Increase Contrast and Reduce Motion;
   - the largest text size;
   - contrast numbers;
   - leaving the editor by tab still saves;
   - offline still opens on PC.

Rough size: Task 0 is 1 session; Tasks 1–3 are 1–2 sessions; Task 4 is 1–2 sessions; Tasks 5–6 are
1 session.
