/** Whether a click on a link in the rich editor opens it: a web link always does (a phone has no Ctrl key);
 *  a note link opens on a plain click when reading, and with Ctrl or Cmd while editing (owner, 21 Dec). */
export function opensOnClick(href: string, o: { editable: boolean; modifier: boolean }): boolean {
  if (/^https?:/i.test(href)) return true;
  return o.modifier || !o.editable;
}
