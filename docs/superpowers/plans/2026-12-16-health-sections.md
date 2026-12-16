# Health & Fitness sections: your own groups of notes, with search

> Draft plan for the owner to review (2026-12-16). Nothing is built yet. Draft picture:
> `docs/mockups/health-section.png`.

**Goal:** each of the four Health & Fitness sections (Health, Fitness, Supplements, Jídelníček) becomes
a page of its own: notes grouped in sections the owner makes ("Add section"), and one search over every
note in that section, titles and text.

**Today:** the four tiles open the general Notes list, filtered to the section (`/notes?collection=health&section=health`),
with a filter on titles only. A note belongs to a section through two frontmatter fields, `collection`
and `section`.

## What the owner sees (see the draft)

- **Head:** back pill "‹ Health & Fitness", the section's picture, its title, and "14 notes · 4 sections".
- **Toolbar:** "Search all of Health…", **+ New note**, **Add section**.
- **Section cards** (two columns on the PC, one on the phone): name, note count, **+** (new note in this
  section) and **⋯** (Rename, Move up, Move down, Delete). Each card shows its 3 newest notes (title, first
  line of text, date, a PDF/IMG mark when the note has an attachment) and "N more", which opens the whole
  section.
- **Not in a section:** a card for notes without one. Every note there today starts here, so nothing is
  lost when this ships.
- **Search:** as you type, the cards show only matching notes, still grouped by section, with the
  matching words highlighted in the line under the title. ✕ clears it. Case and accents don't matter:
  "jidelnicek" finds "Jídelníček".
- **Add section:** a sheet with a name and Add. A new section is an empty card until notes go in.
- **Moving a note:** the note's page gets a "Section" picker (only for notes in a collection).
- **Deleting a section** keeps its notes; they move to "Not in a section". It asks first.

## Decisions (my calls; correct any)

1. **Where the list of sections lives:** in the synced settings file (`.kompas/settings.md`), under
   `noteGroups`, keyed by `health/health`, `health/fitness`…: `[{ id, name }]` in the owner's order.
   *Why:* empty sections must survive, and the order is the owner's. Working them out from the notes
   alone would lose both.
2. **What a note stores:** one frontmatter field, `group: <id>`. Each id is a short random id, so renaming a
   section touches no notes. A note sits in one section at most.
3. **One page for all four:** a new route, `/section/[collection]/[section]`. The four Health tiles open it
   instead of the Notes list. Built for any collection, so Food or Books can get it later without new code.
4. **Search runs on the phone or PC, not on a server:** over the notes already loaded (useNotes). That's
   instant for hundreds of notes [Probable]. Text inside PDFs is not searched, only note text.
5. **Name:** the owner's groups are called "sections" in the app ("Add section", "Not in a section").
   The four tiles stay "Health", "Fitness"…, so the word isn't used twice in one place. *Alternative:* call
   the groups "folders" or "topics" if "section" feels confusing beside the Sections card.

## Tasks (each test first, then code)

1. **Data:** `noteGroups` in shared settings, plus helpers `groupsOf`, `addGroup`, `renameGroup`,
   `moveGroup` and `deleteGroup` (delete clears `group` from its notes). Tests: add/rename/order round
   trip through the settings file; delete moves notes to none; an unknown `group` id counts as "Not in a
   section".
2. **Search:** `searchNotes(notes, query)` → matches with a snippet around the first hit. Tests: title
   hit, text hit, accents and case ignored, several words must all match, snippet cut with "…", empty
   query returns everything.
3. **Section page:** head, toolbar, cards in the owner's order, "Not in a section" last (hidden when
   empty), 3 newest per card with "N more", + makes a note filed in that section. Tests for each, on
   phone and PC widths.
4. **Add / rename / move / delete:** the sheet and the ⋯ menu, with a confirmation for Delete. Tests for each.
5. **Section picker in the note:** in NoteEditor, for notes with a collection. Test: picking writes
   `group`, and the note shows under the new card.
6. **Wiring:** the four tiles open the new page. Sidebar lights Collections, the back pill says
   "Health & Fitness", and the page uses the shared page width and page menu. Notes keeps working
   unchanged for everything else.
7. **Check:** in the browser at PC and phone width, run tsc, lint and jest, commit; deploy only on the owner's word.

## Questions for the owner

- Is **3 notes per card** right, or should cards show all their notes (a longer page)?
- Should **"N more"** open a full list of that section, or just unfold the card in place?
- Should the search ever reach **all four** (Health + Fitness + Supplements + Jídelníček) at once, or is
  one section at a time enough?
