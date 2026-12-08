# obsidian_glass ("Kompas") Collections hubs: feature inventory

Source project: `C:\OTHER\claude project obsidian_glass`. All data lives in Obsidian notes (Markdown + YAML frontmatter) under `04 COLLECTIONS/<✱NAME>/`. Each collection has a hub note named after its folder (`04 COLLECTIONS/✱BOOKS/✱BOOKS.md`); `note.js` routes that exact path to a dedicated hub renderer. Labels in the UI are English; property names, status values and section headings are Czech and must be kept exactly.

## 0. Cross-cutting facts

**Which hubs exist in code**
- Dedicated hub screens: Books, Entertainment, Food, Travel, Tools (all `collections.js`), Money (`money.js`), Health & Fitness (`fitness.js`).
- **Interesting: NO dedicated hub.** It is only an entry in the Home screen's `ORDER` list (`home.js`: FOOD, TRAVEL, ENTERTAINMENT, HEALTH AND FITNESS, PERSONAL GROWTH, BOOKS, MONEY, TOOLS, INTERESTING) and has a homescreen icon (`vault/home/INTERESTING.webp`). `note.js` has no route for `✱INTERESTING`, and nothing in the docs defines its content or templates. Opening it falls to the generic hub view, see section 8.

**Opening a hub:** On Home / Browse, a `✱` folder that has a hub note (`<folder>/<name>.md`) opens that note (`misc.js`); `note.js` then dispatches by exact path to the hub renderer.

**Shared layout (all collections.js hubs)**
- Header (`dn-head hub-head`): the collection's homescreen icon (glass icon, from `✱BOOKS`, `✱ENTERTAINMENT`, `✱FOOD`, `✱TRAVEL`, `✱MONEY`, `✱TOOLS`) next to the H1 title and a one-line subtitle. Right side: tool buttons, then always a `Home` pill (`#/`).
- Body is a 12-column grid of glass `card`s; each has a heading `h2`, an optional count badge on the right and an optional text button. Span classes: s12 (full), s8, s7, s6, s5, s4. Responsive: ≥1240 px uses the spans as named; 861–1240 px s4/s6 become half width, others full; narrow screens (<900 px container) s4/s5/s7/s8 go full width, s6 goes full width under 620 px. Grid flows "row dense".
- Every card has an empty state sentence (quoted in the sections below where useful).
- Filter chips (`chips`): a row of pill toggle buttons (`aria-pressed`), single-select, "All" = empty value; state kept in the view state, redraws on click.
- Cover art: property `cover` = a vault image (path, `![[x.png]]` or `[[x.png]]` wikilink, or `![](path)` markdown) or an `https://` URL. No cover -> a coloured gradient card (2:3 portrait) showing the note title and an optional sub-line. Gradient is chosen deterministically from a hash of the title, 8 palettes: blue, green, orange, red, violet, teal, sand, grey.
- Cover tile (`co-tile`): cover + bold title + small caption; grid `repeat(auto-fill, minmax(96px,1fr))`, gap 14/12 px.
- List row (`blk`): title (+ small sub-line) left, small text/stars right, whole row is a link.
- Stars: 1–5 `★` with unfilled ones dimmed (orange in dark mode).
- Horizontal bar rows (`co-bar`): label, bar, value; bar widths relative to the max.
- Stat blocks (`stats`): 4 big-number tiles with a small caption.
- Hub notes and `✱`-prefixed notes are excluded from counts/lists (`isHub`: name starts with `✱` or note name equals its folder name).
- Notes in the collection folder AND its sub-folders count as items.
- Dates are shown as "12 Nov"; numbers use cs-CZ locale; sorting by name uses Czech collation.
- "New X" buttons call a form dialog, create a note (`api.create` with unique name, frontmatter + body skeleton) and navigate to the new note.
- Item pages (book, film/album, recipe, place) are NOT the plain note view: they render a custom "head" card (cover left, controls right) above field-based sections. Body text stays plain Markdown in the template layout (parsed and re-serialized, unknown sections are preserved at the end). Each item page has: breadcrumbs, a header with a type label + H1 note name, a red trash button (moves the note to trash and returns to the hub). Edits save on change; conflicting external edits show a toast and reload the latest version.
- Rating format: `hodnocení` is read as a whole number 0–5 and accepts `4`, `"4/5"` or `"★★★★"` (count of ★). Written back as a plain integer 1–5 (tap the same star again to clear to null).
- Minutes (`doba`): parses `30`, `30 min`, `1 h 30 min`, `1,5 h`, `2 hod` -> integer minutes.
- GPS (`gps`): `"49.0281, 13.7766"` or a YAML list `[lat, lon]` -> {lat, lon}; validated |lat|≤90, |lon|≤180.
- Property fields on item pages are small inline inputs bound to frontmatter keys (text / number / date), saved on change.
- Tag matching is case-insensitive and ignores a leading `#`.

---

## 1. FOOD (`04 COLLECTIONS/✱FOOD/✱FOOD.md`, `foodHub`)

### 1.1 Header
- Title "Food". Subtitle: `N recipe(s) · N tip(s) · N ready in 30 minutes`.
- Buttons: `Random recipe` (pill; only if at least 1 recipe; opens a random recipe from the currently filtered list, or all), `New tip` (secondary), `New recipe` (primary), Home pill.

### 1.2 Cards in order
1. **Category filter chips** (above the grid, only if any categories exist): `All` + one chip per category found in the recipes' tags (tags minus `recipe`, `recipes`, `tip`, `tips`, `food`). Sorted in the canonical order `breakfast, lunch, dinner, dessert, sauce, traditional, Kristina`, unknown tags after. Labels are capitalised.
2. **Recipes** (s12): count badge = number shown after the filter. A responsive photo grid (`minmax(190px,1fr)`) of recipe cards sorted by name (Czech): a 16:10 photo area (gradient fallback, cover image if present) with up to 3 white pill labels (category tags) overlaid bottom-left; below it the bold title and a meta line `<minutes> min · Snadné|Střední|Náročné · <n> porcí` (or "Add time and difficulty" if empty). Cards lift on hover. Empty: "No recipes yet. Use New recipe, or the Recipe template in Obsidian." / "No recipes in this category."
3. **Tips and tricks** (s6): count; up to 8 tip notes, newest modified first, row = title, right = date modified. Empty text mentions New tip.
4. **Ready in 30 minutes** (s6): recipes with `doba` ≤ 30 min, sorted by minutes ascending, up to 8; row = title, sub-line = category labels joined by " · ", right = "N min".
5. **Difficulty** (s6): three bars: Snadné (green #34c759), Střední (orange #ff9500), Náročné (red #ff3b30) with counts.
6. **Recently added** (s6): last 5 recipes by creation time (fallback modified), right = date.

Recipe vs tip detection: tip = tag `tip` or `tips`, or the note name starts with "tip" or "trik". Recipe = not a tip and (tag `recipe` or has `doba` or `náročnost` key).

### 1.3 Recipe record fields (frontmatter, exact keys)
- `doba` (text; "30 min", "1 h 30 min"), `náročnost` (text; displayed values `Snadné` / `Střední` / `Náročné`; parser also accepts numbers 1–3 and words snad/easy/lehk, stř/med, nároč/těž/hard), `počet porcí` (number, key contains a space), `odkaz` (https URL of the original recipe), `cover`, `tags` (`recipe` + any of the categories `breakfast, lunch, dinner, dessert, sauce, traditional, Kristina`).
- Tip note: `tags: [tip]`, body `## Jak na to`.
- Body template: first line `[[✱FOREVER NOTES]] · [[✱FOOD]]`, then `#### SUROVINY` (bullet list), `#### POSTUP` (numbered list), `#### POZNÁMKY` (bullets). Parser also accepts headings matching surovin|ingredien, postup|steps|method|příprav, poznám|notes at levels 2–6.

### 1.4 Recipe page
- Sub-label "Recipe · N min". Head card: cover (4:3, title + minutes as sub-line), category chips (all 7 categories, toggle the tag, always keeps `recipe` tag), difficulty segmented control (Snadné/Střední/Náročné; tap again clears), fields Time (`doba`, placeholder "např. 45 min"), Servings (`počet porcí`, number), "Original recipe" (`odkaz`) with an `Open ↗` button when it is an https URL, Photo (`cover`, "an image in the vault, or https://…").
- Sections (each a textarea, one item per line): **Ingredients** (placeholder "One ingredient per line, e.g. 500 g mouky"), **Steps** (numbered automatically on save), **Notes**.

### 1.5 Actions
- New recipe dialog: Name (required), Time (`doba`, placeholder "např. 30 min"), Category checkboxes (the 7 categories). Creates `tags: [recipe, ...cats]`, other props null.
- New tip dialog: Tip title (required, placeholder "např. Cibule bez slz"), "How it works" textarea -> body `## Jak na to`.
- Random recipe; category chips (no text search).

### 1.6 External services: none.

---

## 2. TRAVEL (`04 COLLECTIONS/✱TRAVEL/✱TRAVEL.md`, `travelHub`; region page `#/travel/<REGION>`)

### 2.1 Header
- Title "Travel". Subtitle: `N region(s) · N place(s) · N visited`.
- Button: `New place` (primary), Home pill. On a region page: title = region name capitalised (`ŠUMAVA` -> "Šumava"), subtitle `N place(s) · N visited`, extra `Travel` pill back to the hub.
- Regions = direct sub-folders of `✱TRAVEL` (e.g. `ŠUMAVA`, `JESENÍKY`, `KRKONOŠE`, upper case). Each region folder may have its own note (`ŠUMAVA/ŠUMAVA.md`) which opens the region page.

### 2.2 Cards in order
1. **Type filter chips** (if any places have `typ`): `All` + the distinct `typ` values (order: příroda, výhled, jídlo, ubytování, památka, muzeum, pro děti, then others).
2. **Regions** (s12, hub only, not on region pages): tiles (`sect` grid, min 150 px) per region: bold name, "N places · N visited", green progress bar (visited/total); each links to `#/travel/<region>`. Empty: "Regions are the folders inside Travel (ŠUMAVA, JESENÍKY…). New place can make one."
3. **Map** (s7): 300–320 px high rounded box.
   - **Not in Kompas (owner, 2026-12-08: drawn map only, online and offline).** obsidian_glass online: real **Leaflet** map (`/vendor/leaflet.js`, bundled locally) with **OpenStreetMap** raster tiles `https://tile.openstreetmap.org/{z}/{x}/{y}.png` (maxZoom 19, OSM attribution), scroll-wheel zoom off, zoomSnap 0.5. Teardrop pins (orange = want to go, green = visited), hover tooltip with name (+ " · visited"), click opens the place note. Fits bounds to all pins (padding 36, maxZoom 14); a single pin = zoom 13.
   - Fallback (offline or no tile within 6 s): an **offline SVG drawing** of Czechia's outline (hand-simplified ~70-point polygon), 10 labelled cities (Praha, Brno, Ostrava, Plzeň, České Budějovice, Liberec, Olomouc, Hradec Králové, Karlovy Vary, Jihlava), pins positioned by GPS with equirectangular projection (cos 49.8°). On a region page the view zooms around that region's pins. Overlapping pin labels are hidden (shown on hover/focus). Note "Offline drawing · positions from GPS".
   - Legend: visited / want to go, plus "N without gps". Empty: "Add gps (for example 49.0281, 13.7766) to places and they appear on the map."
4. **Want to go** (s5): up to 8 unvisited places, sorted by region then name; row = name, sub-line `Region · typ`. Empty variants: "Everything here is visited." / "No places yet..." 
5. **Best rated** (s6): places with rating ≥ 4, sorted by rating desc, up to 6, stars at right.
6. **Recently visited** (s6): visited places by `navštíveno` date desc, up to 6; sub-line = region (or typ on a region page), right = date.
- All cards (except Regions) respect the type filter. Counts shown in the badges.

### 2.3 Place record fields (frontmatter, exact keys; "Travel Place" template)
- `cover`, `gps` (text "49.0281, 13.7766"), `odkaz` (https link), `typ` (one of: příroda, výhled, jídlo, ubytování, památka, muzeum, pro děti), `region` (upper-case text, mirrors folder), `navštíveno` (date `YYYY-MM-DD`, or true/ano/yes/✓/x; visited if a date or truthy), `hodnocení` (rating 1–5), `note` (short text: parking, opening hours, best season), `tags` (`travel`, `travel_place`, region slug lower-case with dashes).
- Place detection: tag `travel_place`, or has `gps` or `navštíveno`.
- Body: `[[✱TRAVEL]] · [[REGION]]`, `## Proč jet` (bullets), optional `## Poznámky z cesty` (alias dojmy / trip notes) created once there is text.

### 2.4 Place page
- Sub-label "Place · typ". Head card: cover (4:3 with region name as sub-line), a region pill linking to the region page, type chips (7 types; tap again clears), segmented `Want to go | Visited` (choosing Visited writes today's date into `navštíveno`, Want to go clears it), 5 rating stars, fields "Visited on" (date), "GPS" with a `Mapy.cz ↗` button (opens `https://mapy.cz/turisticka?source=coor&id=<lon>%2C<lat>&x=<lon>&y=<lat>&z=15`), "Link" (`odkaz`) with `Open ↗`, "Short note" (`note`), Photo (`cover`).
- Sections: **Why go** (one reason per line), **Notes from the trip** (multi-line text; placeholder changes depending on visited).

### 2.5 Actions
- New place dialog: Place (required), Region (select of existing + "No region"), "or a new region" (text, upper-cased, becomes a new folder), Type (select of the 7), GPS. Creates the note in `✱TRAVEL/<REGION>/` with the template props. On a region page the region is preselected.
- Type chips, region tiles, map pin click.

### 2.6 External services
- Not in Kompas: OpenStreetMap tile server (`tile.openstreetmap.org`) via bundled Leaflet. Kept: the Mapy.cz deep link (just a hyperlink). Everything else offline.

---

## 3. ENTERTAINMENT (`04 COLLECTIONS/✱ENTERTAINMENT/✱ENTERTAINMENT.md`, `entertainmentHub`)

Covers films, series and music albums in one collection.

### 3.1 Header
- Title "Entertainment". Subtitle: `N film(s) · N series · N album(s)`. Button `New` (primary), Home pill.

### 3.2 Cards in order
0. **Kind filter chips** (above grid): `All | Films | Series | Music`. Every card below (counts, lists, stats) honours it, except the header counts.
1. **Watchlist** (s8, when filter is not Music): covers grid of up to 12 not-yet-seen films/series; caption = `Film|Series · year · first genre` (+ " · watching" if status is watching). Empty: "Films and series with the status “chci vidět” collect here." When filter = Music, this slot becomes **Music to listen to** (see 5).
2. **In numbers** (s4): 4 stats: seen/heard count (label "seen or heard", "seen" or "listened" by filter), "on the list" count, "average rating" (1 decimal or –), "rated 4★ or more".
3. **Music to listen to** (s8; only in the All view): cover tiles of unheard albums, caption = artist. Empty: "Albums with the status “chci poslechnout” collect here. Use New → Music (album)."
4. **By genre** (s4 in All view, s6 otherwise): up to 6 horizontal bars of the most common genres (comma-separated `žánr` values, case-insensitive, colours #5856d6, #ff9500, #0066cc, #34c759, #ff3b30, #30b0c7). Empty: "Fill in žánr and the genres add up here."
5. **Recently seen or heard** (s6): up to 6 done items, newest modified first; row = title, sub-line `Film|Seriál|Album · interpret · rok · first genre`, stars right.
6. **Best rated** (s6 in All view, s12 otherwise): cover tiles of up to 12 items rated ≥ 4, ordered by rating desc then recent; caption = stars.

### 3.3 Record fields (frontmatter, exact keys; Movie template + music)
- `typ`: `film` | `seriál` | `album` (also recognised: series/show, album/hudb/music/song/píse/single). Kind is music if `typ` matches music words or `interpret` is set; series if seriál/series/show; else film.
- `interpret` (artist; music only), `rok` (number), `žánr` (text; comma-separated list), `stav`, `hodnocení` (rating), `cover`, `tags` (`entertainment`, plus `music` for albums).
- `stav` values written by the app: films `chci vidět` / `viděno`; series `chci vidět` / `sleduji` / `viděno`; music `chci poslechnout` / `poslechnuto`. "Seen" regex accepts viděn, zhlédnut, watched, slyšen, poslechnut, listened, hotov, dokouk; "watching" accepts sleduj, koukám, watching, poslouch; anything else = want.
- Item detection: tag `entertainment` or has `typ`.
- Body: `[[✱ENTERTAINMENT]]`, albums: `## Oblíbené skladby` (bullets), all: `## Dojem`.

### 3.4 Item page
- Sub-label "Film" / "Series" / "Album · artist". Head card: cover (sub-line artist or year), `Type` segmented (Film | Series | Album; switching keeps status meaning and maintains `music` tag + `typ`), `Status` segmented per kind (Want to watch/listen, Watching [series only], Watched/Listened), 5 rating stars, fields Artist (music only), Year, Genre (placeholder "rock, jazz…" or "drama, komedie…"), Cover.
- Sections: **Favourite tracks** (albums only, one per line), **Impression** (free text; placeholder differs for music).

### 3.5 Actions
- `New` dialog "New film, series or album": Type select (Film / Series / Music (album)), Title (required), Artist (music only). Creates with `stav` = `chci vidět` or `chci poslechnout`, other props null.
- Kind chips.

### 3.6 External services: none.

---

## 4. HEALTH & FITNESS (`04 COLLECTIONS/✱HEALTH AND FITNESS/✱HEALTH AND FITNESS.md`, `fitnessHub` in `fitness.js`; summary only)

- Header: "Health and fitness", subtitle `N workouts this month · N-day streak`; pills: Today (`#/day`), Habit tracker (`#/habits`), Home. (Different header from the other hubs: no hub icon.)
- Cards: **Workouts** (s6): this week (with `/ weekly_goal`), this month, last 30 days, streak; 7-day ring strip of the "Work out" habit (tap toggles the habit in that day's daily note); weekly goal number input (`weekly_goal` property on the hub note) with progress bar. **Recent workouts** (s6): last 8 daily notes with the habit ticked or `Work_routine`. **Weight / Sleep / Steps** (three s4 cards, from daily-note properties `weight` kg, `sleep` hours, `steps`): latest value, 7-day average and difference vs the week before, 14-day mini bar chart, "Today" input writing to the daily note. **Routines** (s6): notes in `ROUTINES` folders (props `typ`, `délka`, `náročnost`) with usage counts. **Next 30 days** (s6): calendar events whose titles match gym/training words. **Sections** (s12): tiles of sub-folders (icons: HEALTH, FITNESS, SUPPLEMENTS, JÍDELNÍČEK), note counts.
- `workout.js` provides the routine page (exercise table, sessions with set timers/rest countdown) and workout task screen; media folder `00 GIFS AND VIDEOS`.
- External services: none (calendar events come from the app's own Google Calendar integration `gcal`).

---

## 5. BOOKS (`04 COLLECTIONS/✱BOOKS/✱BOOKS.md`, `booksHub`)

### 5.1 Header
- Title "Books". Subtitle: `N reading · N read in <year> · N on the list`. Button `New book` (primary), Home pill.

### 5.2 Cards in order (grid)
1. **Reading now** (s8): count; up to 4 books being read, newest start first. Each: cover (84 px column), bold title, small `Author · year`, small `Started 12 Nov · N days`. Empty: "Nothing on the go. Set a book’s status to “čtu” and it shows up here."
2. **Books in <year>** (s4): 4 stats: read this year (by `dočteno` in current year), average rating (all rated read books, 1 decimal or –), reading, want to read.
3. **Want to read** (s8): up to 12 cover tiles, newest modified first, caption = author. Empty: "Books with the status “chci číst” collect here."
4. **To put into practice** (s4): open checkbox lines under the book's heading "Co z toho zavedu do praxe" (any `##` containing "do praxe"/"practice"), up to 8; each row has a green circle tick (marks it done by rewriting the book's note, refused if the note changed meanwhile) and the text with the book name as link. Count "N open". Loads book bodies lazily (up to 60). Empty: "Open to-dos under “Co z toho zavedu do praxe” in your books show up here."
5. **Recently finished** (s6): up to 6 read books, by `dočteno` desc; row = title, sub-line author, right = stars + date finished.
6. **A quote from your books** (s6): one blockquote from any book's `Citáty` section (lines starting with `>`), with a link `Title · Author`; button `Another` cycles. 
7. **All books** (s12): count; filter chips `All | Reading | Want to read | Read`; list of books sorted by name, row = title, sub-line `author · year`, right = stars + status word (want to read / reading / read). Empty: "No books yet. Use New book, or the Book template in Obsidian."

### 5.3 Book record fields (frontmatter, exact keys; Book template)
- `autor` (text), `rok` (number), `stav` (`chci číst` | `čtu` | `přečteno`), `hodnocení` (rating 1–5), `začato` (date), `dočteno` (date), `cover`, `tags: [books]`.
- State logic: read if `stav` matches přečt/dočt/read/hotov OR `dočteno` has a date; reading if `stav` matches čtu/rozečt/reading OR `začato` has a date; else want.
- Book detection on item pages: tag `books`, not a hub.
- Body template: `[[✱FOREVER NOTES]] · [[✱BOOKS]]`; `> [!summary] Hlavní myšlenka v jedné větě` callout; `## Kapitoly` with one block per chapter (`### 1. Name`, `**Shrnutí:** …`, `**Poznámky:**` + bullets); `## Klíčové myšlenky` (numbered); `## Citáty` (blockquotes); `## Co z toho zavedu do praxe` (`- [ ]` checklist).

### 5.4 Book page
- Sub-label "Book". Head card (`bk-head`): cover (shows title + author if no image), segmented `Want to read | Reading | Read` (choosing Reading/Read fills `začato` with today if empty; Read fills `dočteno`; leaving Read clears `dočteno`; `stav` written as the Czech value), 5 rating stars (tap the current one to clear), fields grid Author, Year (number), Started (date), Finished (date); computed line "Read in N days" (finished) or "Reading for N days"; Cover field ("an image in the vault, or https://…").
- Sections (all editable fields): **Main idea** (textarea, "The whole book in one sentence"); **Chapters** (count badge; each chapter: numbered badge, name input, Summary textarea, Notes textarea one-per-line, ✕ remove with Undo toast; `Add chapter` button); **Key ideas** (one per line); **Quotes** (one per line); **To put into practice** (checklist rows with green tick circles, inline text, × delete, `Add item`; badge "N open").

### 5.5 Actions
- New book dialog: Title (required), Author, Chapters (number 1–60, "Leave empty to add them later"; creates that many empty chapter blocks), Status select (Want to read / Reading now / Read; sets `začato`/`dočteno` to today accordingly).
- Status chips on All books; Another quote; tick to-dos.

### 5.6 External services: none (covers are only linked URLs or vault images).

---

## 6. TOOLS (`04 COLLECTIONS/✱TOOLS/✱TOOLS.md`, `toolsHub`)

A library of PC tools (Claude skills/plugins, AI, design resources/apps, websites), mostly captured with Obsidian Web Clipper into the Inbox and moved here. (PROJECT SUMMARY: the 142 installed Claude skills were saved here as tools with category "Claude skills".)

### 6.1 Header
- Title "Tools". Subtitle `N tool(s) in N categor(y/ies)` or "Your library of tools for the PC". Button `Add tool` (primary), Home pill.

### 6.2 Layout, in order
- **Find row**: search input "Find a tool…" (live, 200 ms debounce, keeps focus) matching tool name, note name, one-liner, category, host and command; category chips `All` + each non-empty category (only shown if more than 1 category).
- **Pinned** (s12, only if any): all tools with `oblíbené` true.
- **To sort** (s12, only if any uncategorised): rows with a letter badge, name, `host · description` and a "Category…" select that writes `kategorie` immediately. Hint: "Give each a category so it lands in its section."
- **One section card per category** (s12), title with emoji: Claude skills ✳️, AI 🤖, Design – resources 🎨, Design – apps 🖌️, Development 💻, Productivity ⚡, Websites 🌐 (custom categories get no emoji); count badge and a text button `Add` (opens New tool prefilled with that category). Contains a grid of tool cards.
- Empty states: "Clip a tool’s page with the Web Clipper and move it here from the Inbox, or use Add tool…" / "No tool matches."
- **Tool card**: letter badge (first letter, gradient colour from the name hash) + bold cleaned name + small host (or "no web address"); star button top right (pins/unpins, writes `oblíbené`); one-line description (max ~150 chars); optional **command chip** (monospace code with "Copy" label; click copies the command to the clipboard, toast "Copied"); `Open <host> ↗` link (new tab). Sections sort tools by name.

### 6.3 Tool record fields (frontmatter, exact keys; "Tool" template)
- `kategorie` (free text; fallback key `category`; fixed list for suggestions: Claude skills, AI, Design – resources, Design – apps, Development, Productivity, Websites). If missing, a clip whose title/name/description mentions "claude" plus skill/plugin/mcp is auto-assigned "Claude skills"; otherwise it goes to "To sort".
- `k čemu` (one line; fallbacks `popis`, `description`), `source` (web address; fallbacks `odkaz`, `url`; tracking params utm_*, fbclid, gclid, mc_*, mcp_token, igsh, ref, si are stripped), `příkaz` (install/run command, e.g. `/plugin install …`, `npx …`), `oblíbené` (true/false; also "ano"/"yes"), `created` (date), `tags: [tool]`; clips also bring `title` (name shown = part before the first ": ", owner prefix `owner/` removed).
- Command fallback when `příkaz` is empty: first body line starting `/plugin install|marketplace add`, `npx`, `pipx`, `uvx`, `brew install`, `winget install` (bodies loaded lazily).
- Body template: `[[✱FOREVER NOTES]] · [[✱TOOLS]]`, `## Jak to používám`, `## Tipy`.
- Tools have no custom item page; a tool opens as a normal note.

### 6.4 Actions
- Add tool dialog: Name (required), Web address (https, url input), "What it’s for" (one line), Category (text with datalist of all known categories), "Install or run command (optional)". Creates note directly in `✱TOOLS` with `oblíbené: false`, `created: today`.
- Pin star, copy command, category select, search, category chips.

### 6.5 External services: none (links go to the tool sites; icons are letter badges, no favicons fetched).

---

## 7. MONEY (`04 COLLECTIONS/✱MONEY/✱MONEY.md`, `moneyHub` + detail screens `#/money/<key>`, styled by `css/money.css`)

Laid out after a "Mintora" finance template, glass look. All amounts in Kč (`cs-CZ`, 0 decimals for totals, 2 for transactions). Hub is a 12-col grid (`mn-grid`): ≥1240 px cards are span 4 (hero etc.), 861–1240 px span 6, narrower span 12.

### 7.1 Data model (all in notes under `04 COLLECTIONS/✱MONEY/`, as frontmatter lists; each data note has `money_kind` and tag `money`)
| Note | Property (list of rows) | Row keys |
|---|---|---|
| `Portfolio - akcie.md` | `trades` (new) / `holdings` (legacy) | trades: `date`, `side` (`buy`/`sell`), `symbol` (Yahoo, upper-case), `name`, `qty`, `total` (Kč paid or received incl. fees), `note`. holdings: `name, symbol, qty, cost` |
| `Portfolio - krypto.md` | `trades` / `holdings` | same with `coin` (CoinGecko id, lower-case) instead of `symbol`; `qty` = amount |
| `Spoření děti.md` | `accounts` | `child`, `account`, `balance`, `monthly`, `goal` |
| `Rozpočet.md` | `lines` | `category`, `monthly`, `yearly` (empty = 12 × monthly) |
| `Plánované výdaje.md` | `items` | `item`, `date`, `amount`, `category`, `paid` (bool) |
| `Kategorie.md` | `rules` | `match` (comma-separated words), `category` |
| `TRANSAKCE/YYYY-MM.md` (one per month) | `items` (+ `month`) | `id`, `date`, `amount` (negative = expense), `payee`, `note`, `category` |
- Legacy holdings are shown as dated-less "Opening balance" buy trades; saving the first trade replaces `holdings` with `trades`.
- Other notes in the Money folder (not data notes) appear in the Notes tile. "New note" creates `tags: [money], created: <today>` with body `[[✱FOREVER NOTES]] · [[✱MONEY]]\n\n## Notes`.
- Positions from trades: chronological (undated = opening, first); buys add qty and cost; sells use average cost (sale capped at what is held), realised gain = proceeds minus average-cost share; tracks bought, sold, trade counts, first/last dates. Costs are what you paid in Kč in total, so no exchange rates are needed for gain.

### 7.2 Categories (fixed list, with colours)
Bydlení #0A84FF, Jídlo #30D158, Doprava #FF9F0A, Děti #FF375F, Zdraví #64D2FF, Zábava #BF5AF2, Nákupy #FFD60A, Předplatné #5E5CE6, Dovolená #AC8E68, Ostatní #8E8E93, Příjem #34C759.

### 7.3 Categorization rules
- Positive amount = `Příjem` automatically. Otherwise lowercase `payee + " " + note` is matched by substring against the rule words; the first matching rule wins; no match = `Ostatní`.
- Rules come from `Kategorie.md`; if that note has none, built-in defaults: Jídlo (albert, lidl, kaufland, tesco, billa, penny, globus, rohlik, košík, makro); Doprava (shell, omv, benzina, mol, orlen, čd, regiojet, dpp, dpmb, parkování); Předplatné (netflix, spotify, apple.com, google, disney, hbo, youtube, microsoft); Zdraví (lékárna, dr.max, benu, nemocnice, zubař); Bydlení (čez, innogy, "pre ", e.on, vodárny, nájem, sipo, plyn, internet, o2, t-mobile, vodafone); Nákupy (alza, mall, ikea, decathlon, hornbach, obi, datart); Děti (školka, škola, kroužek).
- Rules are edited in a table sheet ("Category rules" / "Rules" button). Each transaction's category can be changed through a select next to it (saves to the month note).

### 7.4 Bank CSV import (any Czech bank; client-side, no service)
- Triggered by the `Import bank CSV` file button (`.csv`), on hub header and on Cashflow and Transactions detail screens.
- Encoding: read as UTF-8; if replacement characters appear, re-read as Windows-1250 (ČSOB, KB). BOM stripped.
- Parser: delimiter guessed among `;`, tab, `,` (the one splitting the first non-empty line into most columns); quoted fields with `""` escapes; blank lines skipped.
- Header row: first row where both a date and amount column can be guessed (so preamble rows are skipped), else row 0.
- Column guessing (regex, most to least specific; header text): date = "datum zaúčtování/provedení/transakce" > "datum…" > date/zaúčtov; amount = "částka" exact > "částka…/castka" > amount/objem/suma; payee (never a column containing číslo/cislo/number/kód/kod/iban/bic/banky) = "název protiúčtu/protistrany/účtu", protistrana, obchodník, merchant, counterparty name > protistran/protiúčt/příjemce/plátce/counterparty; note = zpráva/zprava > poznámka/popis/message/účel/detail.
- A dialog "Import N rows" shows selects for Date, Amount, Payee/counterparty (optional), Message/note (optional) with the guessed values preselected, and a 3-row preview. Message: "Check which columns hold what. Rows already imported are skipped."
- Amount parsing: removes spaces, nbsp, "Kč", "CZK"; unicode minus -> "-"; if the number ends with `,dd` it is Czech format (dot thousands, comma decimal) else comma thousands. Zero or invalid amounts are dropped.
- Date parsing: `d.m.yyyy` / `dd. mm. yyyy` or ISO `yyyy-mm-dd`.
- Each row becomes `{id, date, amount, payee, note, category}`. `id` = 32-bit FNV hash of `date|amount|payee|note|occurrence-counter` (identical lines on one day get distinct ids). Rows are grouped by month and merged into `TRANSAKCE/YYYY-MM.md` (created with `money_kind: transactions, month, items, tags: [money]`), de-duplicated by id (re-importing adds nothing), sorted newest first. Toast: "N transactions imported" or "Nothing new…".

### 7.5 Header (hub)
- Title "Money" with the ✱MONEY icon. Subtitle: greeting (Good morning / afternoon / evening by hour) + either `<b>X Kč</b> left to spend in <Month> after planned bills` (when a budget exists: monthly budget minus this month's expenses minus open planned expenses dated from today to month end) or the long date.
- Buttons: `Import bank CSV`, `Update prices`, `Sync iDoklad`, `New note` (primary). No Home pill in this header.

### 7.6 Hub cards in order (each title links to a detail screen)
1. **Total wealth** (hero; link `#/money/wealth`): big total = stocks + crypto (current value in Kč) + children's savings. Badge "prices HH:MM" / "updating…". Line `▲/▼ gain Kč  +x.x % on investments` (gain = priced stocks+crypto value minus their cost). Stacked bar of Stocks #0A84FF / Crypto #FF9F0A / Children #30D158 and legend with values.
2. **Cashflow** (`/cashflow`): segmented `This month | 12 months`; three KPIs Income / Expenses / Saved (green/red); 12-month **grouped bar chart** (income vs expenses per month, SVG 640×190, axis 0/50/100% of max, net saved as a polyline, tooltips). Empty: "Import a bank statement (CSV) and your income and expenses show up here month by month."
3. **Stocks** (`/stocks`): total value badge, `Add trade` button; top 5 holdings by value: ticker chip (symbol before the dot, 4 chars), name, `qty × price currency · ±x % today`, right value and gain %; "+ N more". Empty: "Add the shares and ETFs you own (symbols as on Yahoo Finance, e.g. AAPL, CEZ.PR, VWCE.DE)."
4. **Crypto** (`/crypto`): same, coin chip (3-letter), `qty × Kč price · ±x % 24 h`. Empty: "...CoinGecko id (bitcoin, ethereum, solana…)."
5. **Children’s savings** (`/kids`): total, `Edit`; per child: initial chip, name, `account · X Kč a month`, balance and "of goal", progress bar (green), "N % · goal in about N months/years".
6. **Budget** (`/budget`): segmented month / year, `Edit`; total spent vs budget with bar (red when over); per category row with colour dot, bar and `spent / limit` (short form, e.g. "12 tis."), red when over.
7. **Spending** (`/transactions`, badge = month name, `Rules` button): donut chart (SVG ring, 132 px) of this month's expenses by category (excluding Příjem) with spent total in the centre, top 6 categories with %.
8. **Planned expenses** (`/planned`): badge = sum of open items; `Edit`; up to 5 open items sorted by date (checkbox = mark paid; shows date, category, amount; overdue styled late); "+ N more".
9. **Transactions** (`/transactions`, badge = total count): 6 newest rows: category-coloured initial icon, payee (or note), date, inline category select, amount (green "+" for income, "−" for expense, 2 decimals); link "All N transactions". Empty: "Use Import bank CSV…".
10. **Business** (`/business`, badge = year · "iDoklad <last sync date>"): 5 stat tiles: Invoiced this year, Paid, Waiting for payment (with "N overdue", red), Open offers (sum and count), Orders in <year>; a 12-month **invoiced bar chart** (mini columns, month initials); a "Waiting for payment" list (4 nearest due: status dot, number · customer, amount). Empty hints: "Everything is paid." / "Use Sync iDoklad…" / "Connect iDoklad in Settings, then use Sync iDoklad."
11. **Notes** (`Notes`, count + "· N open tasks"): tiles for every other note in the Money folder (non-data notes), tag sub-line, newest first. Empty: "Other notes about money (contracts, plans, ideas) show up here. Use New note."
- Open tasks tagged `money` or located in the Money folder are counted (not listed).

### 7.7 Detail screens (`#/money/<key>`)
Shared header: crumbs `‹ Money` plus a pill row to jump between all 9 detail screens; H1 and subtitle; tool buttons; KPIs row (`mn-kpis`) and tables (`mn-dt`; they turn into labelled cards on phones). Month navigator `‹ November 2026 ›` where relevant. URL query `?m=YYYY-MM&cat=…` pre-sets month/category.
- **wealth** ("Everything you own here, in Kč at today’s prices"): KPIs Total, Invested, Gain on investments, Children’s savings; "By kind" donut (180 px) with linked bars per kind; "Biggest items" table (Item, Kind, Value, Share) over all holdings and children.
- **cashflow**: month navigator + CSV import; KPIs Income, Expenses, Saved, Saved a month (avg over months with data); the 12-month chart; "Month by month" table (Month link to transactions, Income, Expenses, Saved, Savings rate %), total row.
- **stocks / crypto** (`Update prices`, `Add trade`, `Edit trades`): KPIs Value, Paid for what you hold, Gain (not sold), Gain on sales; Holdings table (Holding with symbol/coin, Amount, Price (currency or Kč), Today/24 h %, Value, Paid, Gain Kč + %, Share %) with total row, source note "Prices from Yahoo Finance|CoinGecko, <time>. “Paid” is the average cost of what you still hold, fees included."; **Trades** table (Buy/Sell tag + name, Date or "opening", Pieces/Amount, Price each, Total ±); **Sold completely** table (Bought for, Sold for, Gain) for fully closed positions.
- **kids** (`Edit accounts`): KPIs Saved in all, Deposits a month, Goals in all; one card per child with balance, goal progress, estimated month of reaching the goal at the monthly deposit, and a 1/3/5/10-year projection table (deposits only, no interest).
- **budget**: month navigator, Month/Year toggle, `Edit budget`; KPIs Budget, Spent, Left, Used %; table Category (links to filtered transactions), Budget, Spent, Left, bar; total row; "Not in the budget" card for spent categories with no budget line.
- **planned** (`Edit list`): KPIs Still to pay, This month, Overdue, Paid; groups Overdue, This month, Later, No date, Paid (each a card with count and sum; checkbox toggles paid).
- **transactions**: month navigator, Import CSV, `Category rules`; filter row: search (payee or message), category select, `One month | All`; KPIs Income, Expenses, Balance, "Spending vs last month" % (or Payments count when filtered); "Spending by category" donut + table (Category button filters the list, Spent, Share, Last month) and "Where the money went" top 8 payees; **Payments** list (150 at a time + "Show N more"), with inline category select.
- **business** (`Sync iDoklad`): KPIs Invoiced this year, Paid, Waiting for payment, Overdue; "Invoiced per month" big bar chart; "Issued invoices" table with filter `Unpaid | Overdue | Paid | All` (Invoice number with status dot, Customer, Issued, Due/paid, Amount, count/total footer; note about other-currency invoices excluded from totals); cards Customers <year> (bars, top by revenue), Open offers (from Work area notes tagged `offer`, status in the offer record's open statuses, amount from `amount`), Orders <year> (notes tagged `order`, `date` in the year, `amount`).
- Edit sheets (generic table editor dialog "mn-ed"): rows with typed inputs (text, number, date, checkbox, category select, buy/sell select), add row, remove row, Save; empty rows dropped. Columns: Stocks trades (Date, Buy/sell, Symbol (Yahoo), Name, Pieces, Total incl. fees (Kč), Note); Crypto trades (Coin (CoinGecko id), Amount…); Kids (Child, Account, Balance, Monthly deposit, Goal); Budget (Category, Per month, Per year optional); Planned (What, When, Amount, Category, Paid); Rules (Words in payee or message (comma separated), Category).
- **Add trade** dialog: Date (default today), Buy/Sell, Symbol or Coin (datalist of known holdings), Name (optional), Pieces/Amount, "Total in Kč, fees included", Note. Selling more than held asks for confirmation (only the held quantity counts).

### 7.8 External services and server endpoints (Money)
- **Yahoo Finance** chart API `https://query1.finance.yahoo.com/v8/finance/chart/<symbol>?range=1d&interval=1d` for stock/ETF price, currency, name, daily change; exchange rates to Kč from the same API (`USDCZK=X`, etc., GBp handled as pence). Cached 10 min (quotes) / 1 h (FX), called via the app's own server `GET /api/money/prices?stocks=…&crypto=…`.
- **CoinGecko** `https://api.coingecko.com/api/v3/simple/price?ids=…&vs_currencies=czk&include_24hr_change=true` (free, no key); coin ids lower-case.
- **iDoklad API v3** (Czech invoicing): OAuth2 client-credentials at `https://identity.idoklad.cz/server/connect/token` (scope `idoklad_api`), then `https://api.idoklad.cz/v3/IssuedInvoices?page=N&pageSize=200&sort=DateOfIssue~desc` (up to 20 pages). Client ID/Secret entered in Settings, stored in `data/config.json` on the server, never sent to the browser. Mapped per invoice: `id, no, customer, issued, due, paidOn, total (with VAT), currency, status paid|partly|unpaid`. Cached in `data/invoices.json` (works offline); endpoints `GET /api/money/invoices`, `POST /api/money/invoices/sync`, `POST /api/money/invoices/import` (accepts a pushed list of the same shape, source "csv"). Only CZK invoices are counted in totals.
- Prices fetched once per visit and on `Update prices`, only for positions still held. No bank API: CSV only. The Obsidian-plugin variant (DEVELOPMENT PLAN) replaces the Node server with Obsidian's web requests for the same calls.

---

## 8. INTERESTING (`04 COLLECTIONS/✱INTERESTING/…`)

- **No dedicated hub in code.** `grep` finds "interesting" only in `home.js` (tile order), the homescreen icon list, and static prototype HTML. `DATA.md`, `SCREENS.md`, `DEVELOPMENT PLAN.md`, `PROJECT SUMMARY.md` do not mention it; no template, properties or statuses exist for it. It is an unstructured collection folder.
- What opens: a Home tile and the Collections browser link to the folder's hub note `04 COLLECTIONS/✱INTERESTING/✱INTERESTING.md` if it exists (named like the folder; with `✱`), otherwise to `#/browse/<folder>`. That note is not in the special-case route list, so `note.js` renders the **generic note page** (`generic`), and because it is a hub (tag `forevernotes` or name equals folder name) it appends the generic `hubList` section "In this folder":
  - Header of that section: "In this folder" + button `＋ New note`.
  - Sub-folder tiles (icon from the folder's hub icon, name, "N notes"), each opening the sub-folder's hub note or its browse view.
  - Card list of the notes directly in the folder (max 300), sorted by name: optional cover image (from `cover`, https or vault file), bold title, up to 3 `#tags` (without `forevernotes`), date modified. `＋ New note` makes a plain note (`[[✱FOREVER NOTES]] · [[hubname]]` first line) and opens it in the editor.
  - Empty: "No notes here yet. Use ＋ New note above to add one."
- Above the list the normal note page shows the hub note's own properties (collapsed card) and body text. Interesting content is therefore just free notes (web clips etc.); no fields to rebuild.

---

## 9. Quick reference: services per hub

| Hub | Exists in code | External services |
|---|---|---|
| Food | yes (`foodHub`, recipe page) | none |
| Travel | yes (`travelHub`, region page, place page) | drawn SVG map only in Kompas (obsidian_glass also used OpenStreetMap tiles via Leaflet); Mapy.cz link |
| Entertainment | yes (`entertainmentHub`, item page) | none |
| Health & Fitness | yes (`fitnessHub`, `workout.js`) | none for the hub (calendar events from the app's Google Calendar integration) |
| Books | yes (`booksHub`, book page) | none |
| Money | yes (`moneyHub` + 9 detail screens) | Yahoo Finance, CoinGecko, iDoklad API v3 (+ local CSV bank import, optional iDoklad invoice push endpoint) |
| Tools | yes (`toolsHub`) | none (Web Clipper from Obsidian fills the notes) |
| Interesting | no dedicated hub; generic folder hub only | none |
