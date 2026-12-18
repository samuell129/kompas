// How the area pages lay out their tiles so no tile sits alone on a row (Hallmark, owner's pick 18 Dec:
// part tiles as their own cards, period tiles 2 × 2 on the phone).

/** Columns for N part tiles: two on the phone; on a computer 3 or 4, whichever fills every row. */
export const partColumns = (n: number, phone: boolean) => (phone ? 2 : n % 3 !== 0 && n % 4 === 0 ? 4 : 3);

/** Columns for the Today / This week / This month / This quarter tiles. */
export const quickColumns = (phone: boolean) => (phone ? 2 : 4);

/** A list cut into rows of n; the last row is padded with nulls so every tile keeps its width. */
export function rowsOf<T>(items: T[], n: number): (T | null)[][] {
  const rows: (T | null)[][] = [];
  for (let i = 0; i < items.length; i += n) {
    const row: (T | null)[] = items.slice(i, i + n);
    while (row.length < n) row.push(null);
    rows.push(row);
  }
  return rows;
}
