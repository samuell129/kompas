/** What was typed as "HH:mm": 930, 9, 9:05 and 21.30 too. '' stays empty; null when it is not a time. */
export function readTime(text: string): string | null {
  const s = text.trim();
  if (!s) return '';
  const m = /^(\d{1,2})(?:[:. ]?(\d{2}))?$/.exec(s);
  if (!m || Number(m[1]) > 23 || Number(m[2] ?? 0) > 59) return null;
  return `${m[1].padStart(2, '0')}:${m[2] ?? '00'}`;
}
