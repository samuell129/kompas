// Files whose path is their identity: both devices write the same file, never a "-2" copy.
// A day file is days/YYYY-MM-DD.md; shared settings live directly in .kompas/ (a conflict copy
// such as ".kompas/settings (conflict …).md" is not fixed: it stays a separate file).
// A review is reviews/2026-W50.md, 2026-12.md, 2026-Q4.md or 2026.md.
// The two To-do lists (lists/quick-tasks.md, lists/to-buy.md) are fixed too.
const FIXED = [
  /^reviews\/(\d{4}-W\d{2}|\d{4}-\d{2}|\d{4}-Q[1-4]|\d{4})\.md$/i,
  /^days\/\d{4}-\d{2}-\d{2}\.md$/i,
  /^\.kompas\/[^/()]+\.md$/i,
  /^lists\/(quick-tasks|to-buy)\.md$/i,
];

export const isFixedPath = (path: string): boolean => FIXED.some((re) => re.test(path));

/** The owner's background pictures (src/ui/wallGallery.ts): synced like notes, never shown as notes. */
export const isWallPath = (path: string): boolean => /^walls\/[^/]+\.md$/i.test(path);
