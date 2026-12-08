// Files whose path is their identity: both devices write the same file, never a "-2" copy.
// A day file is days/YYYY-MM-DD.md; shared settings live directly in .kompas/.
const FIXED = [/^days\/\d{4}-\d{2}-\d{2}\.md$/i, /^\.kompas\/[^/]+\.md$/i];

export const isFixedPath = (path: string): boolean => FIXED.some((re) => re.test(path));
