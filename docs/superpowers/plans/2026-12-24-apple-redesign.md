# Apple redesign, direction A

Owner, 24 December 2026: "build everything else as drafted". Drafts: `docs/mockups/apple-redesign/all-pages.html`.
One task, Daily note, Habits, God, Health & Fitness: version 1 of `round2.html` (`round2-pc.png`, `round2-phone.png`), the owner's pick the same day.

1. **Shared layout.** PC: a white sheet beside the strip (`src/ui/Sheet.tsx`); cards on it lose their box. `Split`: list on the left,
   the open thing on the right; a page in a column takes the column for its window (`useWindowSize`). Home and Collections stay on the wallpaper.
2. **Header.** On the phone and in a list column: title, facts, round buttons in one capsule, no picture. In a column also the round "+".
3. **Tasks and Notes.** Four counters filter the list; the project's grey pill; Rich text and Markdown move into the note's menu.
4. **Home, Personal, Work, Inbox, Journal.** Rows with pictures; Overview beside them.
5. **Calendar, Projects, Goals.** The month on the whole sheet, the day beside it; list and open project or goal.
6. **Money, Food, Books, Travel, Worship.** Money's charts stay as they are.
7. **Collections, Entertainment, Tools, Interesting, Settings.**
8. Full tests, difficult data, light and dark, phone and PC, by eye. Then commit; deploy only at the owner's word.
