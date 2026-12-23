/** The first words after a note's title, without Markdown's signs: the grey line of a list. */
export function textAfterTitle(body: string, max = 90): string {
  const lines = body.split(/\r?\n/).filter((l) => l.trim());
  const plain = (l: string) =>
    l
      .replace(/^\s*(?:#{1,6}\s+|>\s?|(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s*)?)/, '')
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/<[^>]+>|\*\*|__|==|~~|`/g, '')
      .trim();
  const text = plain(lines.slice(1).find((l) => plain(l) && !/^\s*(?:---+|```.*)\s*$/.test(l)) ?? '');
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}
