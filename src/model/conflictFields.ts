// A conflict copy holds the whole file with one side's values; these say which of them really clashed, so
// the Conflicts screen shows and replaces only those. A copy without the list clashes as a whole.
export const CONFLICT_FIELDS = 'conflictFields';
/** The text below the header, in that list. */
export const TEXT_FIELD = '(text)';

export const clashedFields = (fields: Record<string, unknown>): string[] | null => {
  const v = fields[CONFLICT_FIELDS];
  return Array.isArray(v) && v.length ? v.map(String) : null;
};
