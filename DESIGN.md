# Design

Status: A3 Gallery (22 December 2026) with the Apple redesign over it, direction A, picked and built on 24 December 2026.
The steps: `docs/superpowers/plans/2026-12-24-apple-redesign.md`. Where a section below and "The sheet and its lists"
disagree, the sheet wins.

The values live in `src/ui/theme.ts`. When this file and the code differ, the code is right: fix this file.

## Look

Your picture on the wall, solid cards hung on it.

- Solid: cards, lists, notes, the calendar, figures, pop-up sheets, menus.
- Glass: only what floats while the page moves under it: the PC's menu strip, the phone's bar, the back button.
- Straight on the wallpaper: page titles, their second line, filters and the page's buttons.
- No glass on content and none on other glass. No heading above a heading, no coloured bar on one side of a new box.

## Colour

| Role | Token | Light | Dark |
|---|---|---|---|
| Card, sheet, note | `solidCard`, `paper` | `#ffffff` | `#1b1d22` |
| Text | `ink` | `#1d1d1f` | `#f5f5f7` |
| Second text on a card | `mute` | `#5f6066` | `#a9afbb` |
| Line | `line` | black, .12 | white, .12 |
| Control, tile, hovered row on a card | `glass2` | `#3c3c43`, .10 | white, .08 |
| Control on the wallpaper | `control` | `#ffffff` | `#2b2e36` |
| Link | `link` | `#0060c0` | `#55adff` |
| Overdue, delete | `danger` | `#c80014` | `#ff857e` |
| Second text on the wallpaper | `onWall2` | per wallpaper | per wallpaper |
| Link on the wallpaper | `onWallLink` | `#004a99` | `#8cc8ff` |
| Warning on the wallpaper | `onWallDanger` | `#980010` | `#ffaea8` |
| Floating glass | `glass` | white, .80, blur | `#1c1f26`, .80, blur |

- On a card use `mute`, `link`, `danger`. On the wallpaper use the `onWall…` colours. Mixing them is the usual fault.
- Buttons and chips ask where they are (`useControlFill`). `GlassCard`, `Surface` and `Paper` tell them. A view
  that paints its own card colour wraps its content in `OnCard`.
- Your own photo gets a veil over it, .80 in light and .70 in dark, so titles read on any picture.
- Reduce transparency or Increase contrast: no picture, no blur, everything solid.

## Contrast

Text at least 4.5:1, icons 3:1. `tests/ui/contrast.test.ts` holds the colours to it: on a control's fill on a card, and
on an all-black or all-white photo.

## The sheet and its lists

- **PC sheet** (`Sheet`): a page is one white sheet beside the menu strip. A card on it has no box, only its title and lines;
  the wallpaper shows round the sheet. Home stays on the wallpaper. On the phone groups stay cards on the wallpaper.
  Without Stretch the sheet is at most 1216 px (list 392, content 824) and stands in the middle; pages on it lay
  themselves out for that width. The calendar takes the whole window (`useWideSheet`).
- **List and open thing** (`Split`, `ListPage`, `useBeside`): from 1000 px a list is 320 to 392 px wide and what it opens
  stands beside it, kept in the address. Nothing open: the page's overview is there. Below 1000 px a thing is a page.
- **Lines** (`RowGroup`, `NavRow`, `Lines`): picture, name, count, chevron, thin lines between. The open one is grey.
- **Details** (`DetailRows`): a name and its value on a line; a tap opens the way to change it. Empty ones wait under
  "More details". Recipes and songs open for reading, with Edit.
- **Page actions** (`TopActions`): at most one filled blue button. The rest are words or round icons, rare ones under the menu.
- **Tasks**: four counters (Overdue, Today, This week, All) filter the list; two by two on the phone and in a narrow list.
- **Seven days** (`WeekDots`): circles to tap, for Bible reading and workouts.
- **An empty page** (`NothingYet`) says what it is for and has one button; no row of zeros.
- **Settings** (`SettingsPanes`): a list with the open part beside it; a line shows its value only where it opens a page.

## Shape

Cards 22 px, radii and spacing from `theme.ts`. Touch targets at least 44 by 44 px on the phone. A control that looks lower
gets the rest as an invisible area: `hitSlop={tapSlop(height)}` with our own `Pressable`.

## Menu strip (PC, from 861 px)

92 px wide, 14 px from the window's edges, radius 28. Logo on top, then icon (22 px) over label (13/16, 600), Settings at
the bottom. The open page: a grey pill and the accent colour, as on the phone's bar. The Inbox count: a red badge.
In a low window the items go from 64 to 46 px high, then the strip scrolls. Ctrl+\ hides it.

Pages show three columns from `THREE_COLUMNS` (1060 px). They read the window from `useWindowSize` (never
`useWindowDimensions`): Text size zooms the page, so at 150 % a 1440 px window has room for 960. Positions measured
in the window are divided by `pageZoom()`.

In a narrow place a name keeps its line and the facts go under it (payments, trades, projects, savings goals); a word
never breaks in the middle.

## Small rules (owner, 23 Dec 2026)

- **Fields** (`TextField`, `RecordPicker`): `t.field` with a 1 px `t.fieldLine`, on a card and on the wallpaper. Grey is a button.
- **High priority** (`HighSign`): an orange "!" before the title, everywhere. Red means overdue, also on the tick circle.
- **Add buttons** (`addText`): "+" and the thing ("+ Goal"). Give a button its full name ("New goal"); a screen reader keeps it.
- **Scroll bar**: thin, at the window's edge on the PC, its room always kept (`PageScroll`), so pages do not jump.
- **An icon on a chosen colour** (`onBadge`): white, or dark on a light colour.
- **A note on the PC** (`NotePage`) is a round card with room around it.
- **Sizes**: from the theme, or one that `tests/ui/sizes.test.ts` keeps. The old sizes go when a page is changed anyway.

## Phone bar and "+"

The bar with the five tabs and, 8 px beside it, the round "+": both 62 px high. The "+" is solid blue with a white icon.
It opens one sheet: what the open page makes first (Recipe, Tip; the first one in blue), then Task, Event and Note. On
Personal and Work a new task already has that area. It hides while the keyboard is open.

Every page with a list or tiles has the bar; which tab is lit is in `phoneTabFor` (`src/ui/sidebarRules.ts`). A page for
one thing (a note, a task, a project) has neither the bar nor the "+".

Below 360 px (or with large text) the "+" sits above the bar. Whatever floats at the bottom adds `usePhoneLift()`, and
`PageScroll` leaves that much more room at the foot.

A dialog opened from a sheet opens after the sheet has gone, otherwise its field loses the cursor (`NewButton`).

## The top of a page on the phone

Option A, owner 23 December 2026 (`docs/mockups/phone-tops`, `src/ui/phoneTop.tsx`): the title with its facts, then one
row at most. The PC keeps its buttons.

- No blue main button and no Home button. A header action says where it goes with `phone`: `new` (the "+" sheet), `top` (a
  round button by the title, for what is used often), `menu` (under the round "⋯", for what is rare), `none`.
- The round buttons stand in the back button's row, else beside the title, below 360 px over it.
- One button for one thing: what a tile or a card on the page already does has no button at the top.
- Filters are one row that swipes; a choice of view is the first pill in it.

## Home

- No Today and no Habits card (owner, 23 December 2026): the Calendar page and the habit tracker have them.
- Phone and up to 1060 px: one column in the saved order. From 1060 px two columns (7 to 5): Ongoing, Areas and
  Collections on the left, the calendar on the right, both about as high. The arrows of Edit Home move the left ones.
- **Calendar**: week numbers before the weeks, no dots for events (owner, 24 December 2026); rows of 48 px, so a day is easy to tap and the card ends near the pictures beside it.
- **Pictures** (`Shelf`): 68 px with a name and a count, on the wallpaper without a card, so `onWall…` colours. Ongoing
  and Areas stand side by side when they follow each other and there is room.

## Areas (owner, 24 Dec 2026)

- From two columns' width: Personal and Work side by side. Each has its picture and counts, one highlighted card (the
  daily note, the next deadline), up to 4 tasks, then up to 3 projects. The rest is behind "+N more".
- Phone and narrow: a card per area with the next 3 tasks.

## Export to PDF (owner, 24 Dec 2026)

- A page says itself that it can be printed: `usePaper` in `paper.ts`. A page that says nothing has no Export to PDF in
  its menu: Home, Inbox, Areas, Settings, search and every list. A private note never has it.
- `content` (a recipe, a note, a task) prints alone, upright. `whole` (calendar, habits, money, health, a daily note, a
  review) keeps its columns, on its side when it is wide. To buy has a menu item of its own.
- Always light. Buttons, hints, empty fields and empty sections are left out (`NOT_PRINTED`); a heading never stands
  alone at the end of a sheet.

## Pictures on pages

- `Pictures` (`src/ui/Pictures.tsx`): a picture on the wallpaper, its name and one line under it, no card. Used by Home's
  shelves, Collections (three in a row) and the parts of Personal and Work (one row on the PC, full rows on the phone).
- The files are 256 px, so a picture is drawn at 128 px at most on the PC, 85 px on the phone.
- Personal, Work, Projects, Goals, Notes and every collection have their picture beside the title. Notes borrows Journal's.

## Note

- `NoteAside` (`src/notes/NoteAside.tsx`): where the note is kept (a folder, a Health section or a collection), checkboxes
  done, when it was edited, how many notes link to it, then the section picker and the tags. `noteFacts.ts` works it out.
- A column of 220 px left of the text from 720 px of the editor's own width; under that a row above the text, picture 44 px,
  hidden while typing on the phone like the tags before it.
- A picture is 120 px in the column; a folder has no picture, so it shows its colour and icon at 72 px. A note kept nowhere
  special shows only the facts. The picture opens the place.

## Tasks

- Three views: By area (the first one on a device where none was chosen), List by date, Board. A chosen view stays.
- By area: the picture and name on the wallpaper, a card of tasks by date under it. Two side by side from 1000 px, a third
  group under the shorter one. An area without open tasks is not drawn; tasks without an area come last.
- The date is at the row's end on the PC and first under the title on the phone.
- The phone's filters are one row that swipes (`FilterStrip`), the view first; the search opens from its round button. A pill with a list inside it
  must be a `Dropdown`, which asks the row for room, or its list is cut off.
- `GlassCard` sets its padding inline: another padding must be inline too, a style sheet loses on the web.

## Charts

Our own, drawn with `react-native-svg` and plain views; no chart library.

- A chart with places along it (months, days) sits in `ChartSlide`: a finger, the mouse or the arrow keys pick a place,
  and the numbers already on the card change to it. No floating bubble. Up and down stays the page's scrolling.
- The rest fades (bars .4, slices .28). The picked place also gets a sign that is not a colour: a dashed line, a bold
  letter, a grey row.
- Colour never stands alone: income is always the left bar, and every slice has a name with its share.
- A line for what goes up and down (weight, sleep), with a scale; bars for daily totals (steps). A day without an entry
  is a dotted line.

## Movement

Plain CSS, no animation library (`motion.ts`, `press.ts`). With Reduce motion only fades stay.

- **Highlight** (`useGlide`): in a switch and in the phone bar it travels to the tapped option, 280 ms. It never moves
  when a page opens. The bars of Home and of Personal or Work share a name (`phone-bar`), so it travels between them too.
- **Menus** (`useGrowFrom`): dropdowns, the page menu and the "+" sheet come out of their button and go back into it in
  140 ms. A choice in the "+" sheet closes it at once: the iPhone opens the keyboard only right after a tap.
- **Swipe** (`SwipeRow`): a task in the List on the phone, right is Done, left is Delete, both with Undo. It counts past
  36 % of the row or on a flick. A repeating task asks first. Only a finger, not on the board, not within 24 px of the
  left edge (the iPhone's own back swipe). A swipe is always a shortcut for something that also has a button.

- **Drag to rearrange** (`Reorder.tsx`): Money's lines, Home's cards, note sections and templates have a handle (=). It
  drags; a tap on it offers Move up and Move down, and the arrow keys move the line too. New lists use it, not ↑ ↓.
- **A finished task** (`useTick`, `useStrike`): a line is drawn through its name in 260 ms, then the task leaves its list.
- **Copied** (`CopyButton`, `tellDone`): a copy button says "Copied" for 2 s; a copy from a menu says it at the bottom.
- **Sync on the phone** (`SyncIcon`): in Home's pill only while something is saved or wrong. The check every minute is silent.
- **Lists over the page** (`useOverPage`): a list beside a field or a handle is drawn over the page, so no card cuts it.

## Narrow windows and the keyboard

- 150 % text on a 390 px phone is a window of 260 px: every page must fit there. Rows wrap or shrink; nothing may stand
  past its card.
- Under 350 px (`NARROW_TABLE`) a seven-day table puts the name and the count on a line above the days, and a card's
  figure goes under its title. Under 360 px the focus timer has two lines.
- Tags over a list on the phone are one row that swipes (`FilterStrip`), so the list keeps its room.
- One control is one Tab stop, with a visible ring. The year's 365 squares are not Tab stops; the month's days are.

## Still to check

On the owner's iPhone in Safari: the redesigned pages, blur, safe areas, the "+" button and swiping the filters.
