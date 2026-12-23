/** The line under Reflections in God: how many there are and how many wait to be read. */
export function reflectionLine(all: number, unread: number): string {
  if (!all) return 'No reflections yet';
  if (all === 1) return unread ? '1 reflection, not read yet' : '1 reflection';
  if (!unread) return `${all} reflections`;
  return `${all} reflections, ${unread === all ? 'none' : `${unread} not`} read yet`;
}
