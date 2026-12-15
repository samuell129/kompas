// Shared by customWall.web.ts and customWall.native.ts: how big a background picture may be.

/** OneDrive takes at most 4 MB in one simple upload; keep room for the frontmatter. */
export const MAX_WALL_CHARS = 3_900_000;
export const MAX_SIDE = 2560;
/** Tried in order until the picture fits one upload: [long side, JPEG quality]. */
export const ATTEMPTS: readonly [number, number][] = [
  [MAX_SIDE, 0.85],
  [MAX_SIDE, 0.7],
  [1920, 0.7],
  [1600, 0.6],
];
export const fits = (dataUri: string) => dataUri.length <= MAX_WALL_CHARS;
export const TOO_BIG = 'That picture is too large to sync. Try a smaller one.';
